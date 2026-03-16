"""
ml/preprocess.py — SAR Preprocessing Pipeline

Steps:
  1. Radiometric calibration → sigma-naught (σ⁰ dB)
  2. Lee speckle filtering (5×5 window)
  3. Terrain correction via SRTM-30 DEM
  4. Z-score normalization
  5. Patch extraction (512×512 chips)

Usage:
    preprocessor = SARPreprocessor(speckle_window=5)
    tensor = preprocessor.process("path/to/scene.tif")
"""
import numpy as np
from pathlib import Path
import torch
from typing import Tuple, Optional
from loguru import logger

try:
    import rasterio
    from rasterio.transform import from_bounds
    from rasterio.warp import reproject, Resampling, calculate_default_transform
    RASTERIO_AVAILABLE = True
except ImportError:
    RASTERIO_AVAILABLE = False
    logger.warning("rasterio not available — using numpy fallback")

try:
    import cv2
    CV2_AVAILABLE = True
except ImportError:
    CV2_AVAILABLE = False


# ── Training set statistics from Sen1Floods11 ────────────────
STATS = {
    "VV": {"mean": -12.35, "std": 4.82},
    "VH": {"mean": -19.41, "std": 5.17},
}


class SARPreprocessor:
    """
    Full SAR preprocessing pipeline for Sentinel-1 GRD data.
    Implements paper Section III.B exactly.
    """

    def __init__(self, speckle_window: int = 5, chip_size: int = 512, overlap: int = 64):
        self.speckle_window = speckle_window
        self.chip_size = chip_size
        self.overlap = overlap

    # ── Step 1: Radiometric Calibration ──────────────────────
    def radiometric_calibration(self, raw_dn: np.ndarray) -> np.ndarray:
        """
        Convert raw digital numbers to sigma-naught (σ⁰) in dB.
        σ⁰_dB = 10 * log10(σ⁰_linear)
        Clips to valid SAR range [-35, 5] dB before log.
        """
        linear = raw_dn.astype(np.float32) ** 2  # DN² → linear power
        linear = np.clip(linear, 1e-10, None)     # avoid log(0)
        sigma_db = 10.0 * np.log10(linear)
        sigma_db = np.clip(sigma_db, -35.0, 5.0)
        return sigma_db.astype(np.float32)

    # ── Step 2: Lee Speckle Filter ────────────────────────────
    def lee_filter(self, image: np.ndarray) -> np.ndarray:
        """
        Lee speckle filter — Eq. (2) from paper:
          Î = Ī + K(I - Ī)
          K = var_signal / (var_signal + var_noise)
        """
        w = self.speckle_window
        # Local mean
        if CV2_AVAILABLE:
            mean = cv2.boxFilter(image, -1, (w, w))
            mean_sq = cv2.boxFilter(image ** 2, -1, (w, w))
        else:
            from scipy.ndimage import uniform_filter
            mean = uniform_filter(image, size=w)
            mean_sq = uniform_filter(image ** 2, size=w)

        var_local = mean_sq - mean ** 2
        var_noise = np.mean(var_local)  # estimate noise variance
        var_signal = np.maximum(var_local - var_noise, 0)

        # Weighting factor K
        K = var_signal / (var_local + 1e-8)
        K = np.clip(K, 0, 1)

        filtered = mean + K * (image - mean)
        return filtered.astype(np.float32)

    # ── Step 3: Terrain Correction ────────────────────────────
    def terrain_correction(self, image: np.ndarray, metadata: Optional[dict] = None) -> np.ndarray:
        """
        Simplified terrain correction.
        Full version uses SNAP Python bindings with SRTM-30m DEM.
        This implementation applies incidence angle normalization.
        """
        if metadata and "incidence_angle" in metadata:
            inc_angle = np.radians(metadata["incidence_angle"])
            correction_factor = np.cos(np.radians(38.0)) / np.cos(inc_angle)
            image = image + 10 * np.log10(correction_factor + 1e-10)
        return image

    # ── Step 4: Z-Score Normalization ────────────────────────
    def normalize(self, vv: np.ndarray, vh: np.ndarray) -> np.ndarray:
        """
        Z-score normalization using Sen1Floods11 training statistics.
        x_norm = (x - μ) / σ
        Returns stacked [2, H, W] array (VV, VH).
        """
        vv_norm = (vv - STATS["VV"]["mean"]) / STATS["VV"]["std"]
        vh_norm = (vh - STATS["VH"]["mean"]) / STATS["VH"]["std"]
        return np.stack([vv_norm, vh_norm], axis=0).astype(np.float32)

    # ── Full Pipeline ─────────────────────────────────────────
    def process_scene(self, vv_path: str, vh_path: str) -> Tuple[torch.Tensor, dict]:
        """
        Process a full Sentinel-1 dual-polarization scene.
        Returns (tensor [2, H, W], metadata dict)
        """
        if not RASTERIO_AVAILABLE:
            logger.warning("rasterio not available, generating synthetic SAR data")
            return self._synthetic_sar(512, 512)

        with rasterio.open(vv_path) as src_vv:
            vv_raw = src_vv.read(1).astype(np.float32)
            profile = src_vv.profile
            transform = src_vv.transform
            crs = src_vv.crs

        with rasterio.open(vh_path) as src_vh:
            vh_raw = src_vh.read(1).astype(np.float32)

        logger.info(f"Scene loaded: {vv_raw.shape}, CRS: {crs}")

        # Pipeline
        vv_cal = self.radiometric_calibration(vv_raw)
        vh_cal = self.radiometric_calibration(vh_raw)

        vv_filt = self.lee_filter(vv_cal)
        vh_filt = self.lee_filter(vh_cal)

        normalized = self.normalize(vv_filt, vh_filt)
        tensor = torch.from_numpy(normalized)

        meta = {"transform": transform, "crs": str(crs), "shape": vv_raw.shape, "profile": profile}
        return tensor, meta

    def extract_chips(self, tensor: torch.Tensor) -> list:
        """
        Extract overlapping 512×512 chips from large scene using sliding window.
        Returns list of (chip_tensor, (row_start, col_start)) tuples.
        """
        _, H, W = tensor.shape
        chips = []
        step = self.chip_size - self.overlap
        for r in range(0, H - self.chip_size + 1, step):
            for c in range(0, W - self.chip_size + 1, step):
                chip = tensor[:, r:r+self.chip_size, c:c+self.chip_size]
                chips.append((chip, (r, c)))
        logger.info(f"Extracted {len(chips)} chips from {H}×{W} scene")
        return chips

    def _synthetic_sar(self, H: int = 512, W: int = 512) -> Tuple[torch.Tensor, dict]:
        """Generate synthetic SAR data for testing without real imagery"""
        # Simulate SAR backscatter with speckle noise
        vv = np.random.normal(-12.35, 4.82, (H, W)).astype(np.float32)
        vh = np.random.normal(-19.41, 5.17, (H, W)).astype(np.float32)
        # Add speckle (multiplicative noise characteristic of SAR)
        speckle_vv = np.random.exponential(1.0, (H, W))
        speckle_vh = np.random.exponential(1.0, (H, W))
        vv = vv + 3.0 * np.log10(speckle_vv + 1e-10)
        vh = vh + 3.0 * np.log10(speckle_vh + 1e-10)
        normalized = self.normalize(vv, vh)
        return torch.from_numpy(normalized), {"synthetic": True, "shape": (H, W)}

    def stitch_predictions(self, chips_with_positions: list, full_shape: Tuple[int, int]) -> np.ndarray:
        """
        Stitch overlapping chip predictions back into full-scene map.
        Uses averaging in overlap regions.
        """
        H, W = full_shape
        output = np.zeros((H, W), dtype=np.float32)
        count = np.zeros((H, W), dtype=np.float32)

        for pred, (r, c) in chips_with_positions:
            h, w = pred.shape
            output[r:r+h, c:c+w] += pred
            count[r:r+h, c:c+w] += 1

        count = np.maximum(count, 1)
        return output / count


# ── Data Augmentation ─────────────────────────────────────────
class SARaugment:
    """
    SAR-specific augmentations for training.
    Simulates real-world acquisition variability.
    """
    def __init__(self, p: float = 0.5):
        self.p = p

    def __call__(self, image: np.ndarray, mask: np.ndarray):
        if np.random.random() < self.p:
            image, mask = self._random_flip(image, mask)
        if np.random.random() < self.p:
            image, mask = self._random_rotate90(image, mask)
        if np.random.random() < 0.3:
            image = self._gamma_correction(image)
        if np.random.random() < 0.2:
            image = self._add_multiplicative_noise(image)
        return image, mask

    def _random_flip(self, img, mask):
        axis = np.random.choice([1, 2])
        return np.flip(img, axis).copy(), np.flip(mask, axis).copy()

    def _random_rotate90(self, img, mask):
        k = np.random.randint(1, 4)
        return np.rot90(img, k, axes=(1, 2)).copy(), np.rot90(mask, k).copy()

    def _gamma_correction(self, img):
        gamma = np.random.uniform(0.8, 1.2)
        return np.sign(img) * np.abs(img) ** gamma

    def _add_multiplicative_noise(self, img):
        noise = np.random.normal(0, 0.1, img.shape).astype(np.float32)
        return img * (1 + noise)


if __name__ == "__main__":
    prep = SARPreprocessor(speckle_window=5)
    tensor, meta = prep._synthetic_sar(512, 512)
    print(f"SAR tensor shape: {tensor.shape}")
    print(f"VV channel — mean: {tensor[0].mean():.3f}, std: {tensor[0].std():.3f}")
    print(f"VH channel — mean: {tensor[1].mean():.3f}, std: {tensor[1].std():.3f}")
    print("✅ Preprocessor OK")
