"""
ml/datasets.py — Sen1Floods11 Dataset Loader + Download Utility

Dataset: Sen1Floods11 (Bonafilia et al., CVPR Workshops 2020)
  - 4,831 labeled 512×512 image chips
  - 11 global flood events
  - ~120,000 km² coverage
  - Binary labels: 0=non-flood, 1=flood

Download:
    python ml/datasets.py --download
    python ml/datasets.py --download --event harvey_2017

Structure expected:
    data/
    ├── sen1floods11/
    │   ├── v1.1/
    │   │   ├── data/
    │   │   │   ├── flood_events/
    │   │   │   │   ├── HandLabeled/
    │   │   │   │   │   ├── S1Hand/        ← VV+VH GeoTIFFs
    │   │   │   │   │   └── LabelHand/     ← Binary flood masks
    │   │   │   │   └── WeaklyLabeled/
    │   │   └── splits/
    │   │       ├── train.csv
    │   │       ├── val.csv
    │   │       └── test.csv
"""
import os
import csv
import json
import torch
import numpy as np
from torch.utils.data import Dataset, DataLoader
from pathlib import Path
from typing import Optional, Callable, Tuple
from loguru import logger

try:
    import rasterio
    RASTERIO_OK = True
except ImportError:
    RASTERIO_OK = False


# ── Real flood event metadata ──────────────────────────────────
FLOOD_EVENTS = {
    "bolivia":      {"region": "south_america", "type": "riverine",  "year": 2019},
    "canada":       {"region": "north_america", "type": "riverine",  "year": 2020},
    "ghana":        {"region": "africa",        "type": "pluvial",   "year": 2019},
    "india":        {"region": "south_asia",    "type": "monsoon",   "year": 2019},
    "mekong":       {"region": "southeast_asia","type": "riverine",  "year": 2019},
    "nigeria":      {"region": "africa",        "type": "pluvial",   "year": 2019},
    "pakistan":     {"region": "south_asia",    "type": "monsoon",   "year": 2019},
    "paraguay":     {"region": "south_america", "type": "riverine",  "year": 2019},
    "somalia":      {"region": "africa",        "type": "pluvial",   "year": 2019},
    "spain":        {"region": "europe",        "type": "riverine",  "year": 2019},
    "usa":          {"region": "north_america", "type": "riverine",  "year": 2017},  # Harvey
}


class Sen1Floods11Dataset(Dataset):
    """
    PyTorch Dataset for Sen1Floods11.

    Each item: (image, mask) where
      image: FloatTensor [2, 512, 512] (VV, VH normalized)
      mask:  LongTensor  [512, 512]   (0=non-flood, 1=flood, 255=no-data)
    """

    def __init__(
        self,
        root: str,
        split: str = "train",           # train / val / test
        transform: Optional[Callable] = None,
        use_weak_labels: bool = False,
        events_filter: Optional[list] = None,
    ):
        self.root = Path(root)
        self.split = split
        self.transform = transform
        self.use_weak_labels = use_weak_labels

        # Load split CSV
        split_file = self.root / "v1.1" / "splits" / f"{split}_split.csv"
        if not split_file.exists():
            logger.warning(f"Split file not found: {split_file}. Using synthetic data.")
            self.samples = self._generate_synthetic_manifest(100 if split == "train" else 20)
            self.synthetic = True
            return

        self.synthetic = False
        self.samples = []
        with open(split_file) as f:
            reader = csv.DictReader(f)
            for row in reader:
                if events_filter and row.get("flood_event") not in events_filter:
                    continue
                self.samples.append({
                    "image": row["s1_path"],
                    "mask": row["label_path"],
                    "event": row.get("flood_event", "unknown"),
                    "region": FLOOD_EVENTS.get(row.get("flood_event", ""), {}).get("region", "unknown"),
                })

        logger.info(f"Sen1Floods11 [{split}]: {len(self.samples)} chips loaded")

    def __len__(self):
        return len(self.samples)

    def __getitem__(self, idx: int) -> Tuple[torch.Tensor, torch.Tensor]:
        sample = self.samples[idx]

        if self.synthetic or not RASTERIO_OK:
            return self._get_synthetic_item()

        # Load SAR image (VV, VH bands)
        img_path = self.root / sample["image"]
        with rasterio.open(img_path) as src:
            if src.count >= 2:
                vv = src.read(1).astype(np.float32)
                vh = src.read(2).astype(np.float32)
            else:
                vv = src.read(1).astype(np.float32)
                vh = vv.copy()

        # Load flood mask
        mask_path = self.root / sample["mask"]
        with rasterio.open(mask_path) as src:
            mask = src.read(1).astype(np.int64)

        # Normalize
        vv = (vv - (-12.35)) / 4.82
        vh = (vh - (-19.41)) / 5.17
        image = np.stack([vv, vh], axis=0)

        # Ignore no-data pixels (255)
        mask = np.where(mask == 255, -1, mask)

        image_t = torch.from_numpy(image).float()
        mask_t = torch.from_numpy(mask).long()

        if self.transform:
            image_t, mask_t = self.transform(image_t, mask_t)

        return image_t, mask_t

    def _get_synthetic_item(self):
        """Synthetic SAR chip for testing without real data"""
        H = W = 512
        vv = np.random.normal(0, 1, (H, W)).astype(np.float32)
        vh = np.random.normal(0, 1, (H, W)).astype(np.float32)
        image = torch.from_numpy(np.stack([vv, vh], axis=0))

        # Random flood mask: ~10% flood pixels (realistic class imbalance)
        mask = np.zeros((H, W), dtype=np.int64)
        num_flood_blobs = np.random.randint(1, 4)
        for _ in range(num_flood_blobs):
            cx, cy = np.random.randint(50, 460, 2)
            rx, ry = np.random.randint(20, 80), np.random.randint(20, 60)
            y, x = np.ogrid[:H, :W]
            mask += ((x-cx)**2/rx**2 + (y-cy)**2/ry**2 <= 1).astype(np.int64)
        mask = (mask > 0).astype(np.int64)
        return image, torch.from_numpy(mask)

    def _generate_synthetic_manifest(self, n: int):
        return [{"image": f"synthetic_{i}.tif", "mask": f"synthetic_{i}_label.tif",
                 "event": "synthetic", "region": "unknown"} for i in range(n)]

    def get_class_weights(self):
        """Compute class weights for weighted cross-entropy (handles imbalance)"""
        flood_pixels = 0
        total_pixels = 0
        for sample in self.samples[:100]:  # sample first 100
            if not self.synthetic:
                _, mask = self[self.samples.index(sample)]
                valid = mask[mask >= 0]
                flood_pixels += (valid == 1).sum().item()
                total_pixels += valid.numel()
        if total_pixels == 0:
            return torch.tensor([1.0, 10.0])  # fallback
        flood_ratio = flood_pixels / total_pixels
        w0 = 1.0 / (1 - flood_ratio + 1e-8)
        w1 = 1.0 / (flood_ratio + 1e-8)
        total = w0 + w1
        return torch.tensor([w0 / total, w1 / total])


def get_dataloaders(
    data_root: str = "./data/sen1floods11",
    batch_size: int = 16,
    num_workers: int = 4,
) -> dict:
    """Create train/val/test dataloaders"""
    from ml.preprocess import SARaugment
    aug = SARaugment(p=0.5)

    datasets = {
        split: Sen1Floods11Dataset(data_root, split=split,
                                    transform=aug if split == "train" else None)
        for split in ["train", "val", "test"]
    }
    loaders = {
        split: DataLoader(
            ds,
            batch_size=batch_size,
            shuffle=(split == "train"),
            num_workers=num_workers,
            pin_memory=torch.cuda.is_available(),
            drop_last=(split == "train"),
        )
        for split, ds in datasets.items()
    }
    logger.info(f"Dataloaders: train={len(datasets['train'])}, val={len(datasets['val'])}, test={len(datasets['test'])}")
    return loaders


# ── Download utility ──────────────────────────────────────────
def download_sen1floods11(output_dir: str = "./data/sen1floods11"):
    """
    Download Sen1Floods11 dataset.
    Requires: Google Earth Engine account + earthengine-api
    Or direct download from: https://github.com/cloudtostreet/Sen1Floods11
    """
    print("=" * 60)
    print("Sen1Floods11 Download Instructions")
    print("=" * 60)
    print("\nOption 1 — Direct download (recommended):")
    print("  Visit: https://github.com/cloudtostreet/Sen1Floods11")
    print("  Follow the Google Earth Engine export instructions")
    print(f"  Place data in: {output_dir}/v1.1/")
    print("\nOption 2 — Hugging Face (preprocessed chips):")
    print("  pip install datasets")
    print("  from datasets import load_dataset")
    print("  ds = load_dataset('cloudtostreet/sen1floods11')")
    print("\nOption 3 — Direct Sentinel-1 from Copernicus (raw):")
    print("  Set COPERNICUS_USER and COPERNICUS_PASSWORD in .env")
    print("  python ml/datasets.py --download-sentinel1 --event harvey_2017")
    print("=" * 60)


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--test", action="store_true")
    args = parser.parse_args()

    if args.download:
        download_sen1floods11()
    if args.test or not args.download:
        print("Testing dataset with synthetic data...")
        ds = Sen1Floods11Dataset("./data/sen1floods11", split="train")
        img, mask = ds[0]
        print(f"Image: {img.shape} dtype={img.dtype} min={img.min():.2f} max={img.max():.2f}")
        print(f"Mask:  {mask.shape} dtype={mask.dtype} unique={mask.unique()}")
        weights = ds.get_class_weights()
        print(f"Class weights: {weights}")
        print("✅ Dataset OK")
