"""
ml/train.py — Training Script for SAR Flood Segmentation

Usage:
    # Train DeepLabv3+ ResNet101 (best model from paper)
    python ml/train.py --model deeplabv3_r101 --epochs 100 --batch-size 16

    # Train U-Net (faster, lighter)
    python ml/train.py --model unet --epochs 100 --batch-size 32

    # Resume training
    python ml/train.py --model deeplabv3_r101 --resume ./ml/weights/checkpoint.pth
"""
import argparse
import os
import time
from pathlib import Path
import torch
import torch.nn as nn
import torch.optim as optim
from torch.optim.lr_scheduler import CosineAnnealingWarmRestarts
from loguru import logger
import json

from ml.model import get_model, get_loss
from ml.datasets import get_dataloaders


def compute_metrics(pred: torch.Tensor, target: torch.Tensor):
    """Compute OA, IoU, F1, Precision, Recall"""
    pred_bin = (pred > 0.5).long()
    target = target.long()
    valid = target >= 0

    pred_flat = pred_bin[valid].float()
    tgt_flat = target[valid].float()

    TP = (pred_flat * tgt_flat).sum()
    TN = ((1 - pred_flat) * (1 - tgt_flat)).sum()
    FP = (pred_flat * (1 - tgt_flat)).sum()
    FN = ((1 - pred_flat) * tgt_flat).sum()

    eps = 1e-8
    oa = (TP + TN) / (TP + TN + FP + FN + eps)
    iou = TP / (TP + FP + FN + eps)
    precision = TP / (TP + FP + eps)
    recall = TP / (TP + FN + eps)
    f1 = 2 * precision * recall / (precision + recall + eps)

    return {
        "oa": oa.item(), "iou": iou.item(),
        "f1": f1.item(), "precision": precision.item(), "recall": recall.item()
    }


def train_epoch(model, loader, optimizer, criterion, device, scaler=None):
    model.train()
    total_loss = 0
    metrics_sum = {"oa": 0, "iou": 0, "f1": 0, "precision": 0, "recall": 0}

    for batch_idx, (images, masks) in enumerate(loader):
        images = images.to(device)
        masks = masks.to(device)

        optimizer.zero_grad()

        with torch.cuda.amp.autocast(enabled=(scaler is not None)):
            outputs = model(images)
            logits = outputs["out"]

            # DeepLab returns [B, num_classes, H, W]; take flood class logit
            if logits.shape[1] == 2:
                logits = logits[:, 1, :, :]  # flood class logit [B, H, W]

            loss = criterion(logits, (masks == 1).float())

        if scaler:
            scaler.scale(loss).backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            scaler.step(optimizer)
            scaler.update()
        else:
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optimizer.step()

        total_loss += loss.item()
        with torch.no_grad():
            probs = torch.sigmoid(logits)
            m = compute_metrics(probs, masks)
            for k in metrics_sum:
                metrics_sum[k] += m[k]

        if (batch_idx + 1) % 20 == 0:
            logger.info(f"  Batch {batch_idx+1}/{len(loader)} | loss={loss.item():.4f} | iou={m['iou']:.3f}")

    n = len(loader)
    return total_loss / n, {k: v / n for k, v in metrics_sum.items()}


@torch.no_grad()
def validate(model, loader, criterion, device):
    model.eval()
    total_loss = 0
    metrics_sum = {"oa": 0, "iou": 0, "f1": 0, "precision": 0, "recall": 0}

    for images, masks in loader:
        images = images.to(device)
        masks = masks.to(device)
        outputs = model(images)
        logits = outputs["out"]
        if logits.shape[1] == 2:
            logits = logits[:, 1, :, :]
        loss = criterion(logits, (masks == 1).float())
        total_loss += loss.item()
        probs = torch.sigmoid(logits)
        m = compute_metrics(probs, masks)
        for k in metrics_sum:
            metrics_sum[k] += m[k]

    n = len(loader)
    return total_loss / n, {k: v / n for k, v in metrics_sum.items()}


def train(args):
    # ── Setup ─────────────────────────────────────────────────
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    logger.info(f"Device: {device}")
    if torch.cuda.is_available():
        logger.info(f"GPU: {torch.cuda.get_device_name(0)}")

    weights_dir = Path("./ml/weights")
    weights_dir.mkdir(parents=True, exist_ok=True)

    # ── Data ──────────────────────────────────────────────────
    loaders = get_dataloaders(
        data_root=args.data_root,
        batch_size=args.batch_size,
        num_workers=args.num_workers,
    )

    # ── Model ─────────────────────────────────────────────────
    logger.info(f"Loading model: {args.model}")
    model = get_model(args.model, num_classes=2, pretrained=not args.no_pretrain)
    model = model.to(device)

    total_params = sum(p.numel() for p in model.parameters()) / 1e6
    logger.info(f"Parameters: {total_params:.1f}M")

    # ── Loss ──────────────────────────────────────────────────
    criterion = get_loss(args.loss)

    # ── Optimizer ─────────────────────────────────────────────
    optimizer = optim.Adam(
        model.parameters(),
        lr=args.lr,
        betas=(0.9, 0.999),
        weight_decay=1e-5
    )
    scheduler = CosineAnnealingWarmRestarts(optimizer, T_0=10, T_mult=2)
    scaler = torch.cuda.amp.GradScaler() if torch.cuda.is_available() else None

    # ── Resume ────────────────────────────────────────────────
    start_epoch = 0
    best_iou = 0.0
    if args.resume and Path(args.resume).exists():
        ckpt = torch.load(args.resume, map_location=device)
        model.load_state_dict(ckpt["model"])
        optimizer.load_state_dict(ckpt["optimizer"])
        start_epoch = ckpt["epoch"] + 1
        best_iou = ckpt.get("best_iou", 0)
        logger.info(f"Resumed from epoch {start_epoch}, best IoU: {best_iou:.3f}")

    # ── Training Loop ─────────────────────────────────────────
    history = []
    patience_counter = 0

    for epoch in range(start_epoch, args.epochs):
        t0 = time.time()
        logger.info(f"\n{'='*50}")
        logger.info(f"Epoch {epoch+1}/{args.epochs} | LR: {optimizer.param_groups[0]['lr']:.2e}")

        train_loss, train_m = train_epoch(model, loaders["train"], optimizer, criterion, device, scaler)
        val_loss, val_m = validate(model, loaders["val"], criterion, device)
        scheduler.step()

        elapsed = time.time() - t0
        logger.info(
            f"Train | loss={train_loss:.4f} oa={train_m['oa']*100:.1f}% iou={train_m['iou']*100:.1f}% f1={train_m['f1']:.3f}"
        )
        logger.info(
            f"Val   | loss={val_loss:.4f}  oa={val_m['oa']*100:.1f}% iou={val_m['iou']*100:.1f}% f1={val_m['f1']:.3f} ({elapsed:.0f}s)"
        )

        history.append({"epoch": epoch+1, "train": train_m, "val": val_m})

        # ── Save best ─────────────────────────────────────────
        if val_m["iou"] > best_iou:
            best_iou = val_m["iou"]
            patience_counter = 0
            torch.save({
                "epoch": epoch,
                "model": model.state_dict(),
                "optimizer": optimizer.state_dict(),
                "best_iou": best_iou,
                "val_metrics": val_m,
                "model_name": args.model,
            }, weights_dir / f"{args.model}_best.pth")
            logger.info(f"  ✅ New best IoU: {best_iou*100:.2f}% — saved")
        else:
            patience_counter += 1

        # ── Checkpoint every 10 epochs ────────────────────────
        if (epoch + 1) % 10 == 0:
            torch.save({"epoch": epoch, "model": model.state_dict(),
                       "optimizer": optimizer.state_dict()},
                      weights_dir / f"{args.model}_epoch{epoch+1}.pth")

        # ── Early stopping ────────────────────────────────────
        if patience_counter >= args.patience:
            logger.info(f"Early stopping at epoch {epoch+1} (patience={args.patience})")
            break

    # ── Final test evaluation ─────────────────────────────────
    logger.info("\n" + "="*50)
    logger.info("FINAL TEST EVALUATION")
    best_ckpt = torch.load(weights_dir / f"{args.model}_best.pth", map_location=device)
    model.load_state_dict(best_ckpt["model"])
    _, test_m = validate(model, loaders["test"], criterion, device)
    logger.info(
        f"Test | OA={test_m['oa']*100:.1f}% IoU={test_m['iou']*100:.1f}% "
        f"F1={test_m['f1']:.3f} Precision={test_m['precision']*100:.1f}% Recall={test_m['recall']*100:.1f}%"
    )

    # Save results
    results = {"model": args.model, "test_metrics": test_m, "best_val_iou": best_iou, "history": history}
    with open(weights_dir / f"{args.model}_results.json", "w") as f:
        json.dump(results, f, indent=2)
    logger.info(f"Results saved to {weights_dir}/{args.model}_results.json")
    return results


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train SAR Flood Segmentation Model")
    parser.add_argument("--model", default="deeplabv3_r101",
                        choices=["deeplabv3_r101", "deeplabv3_r50", "unet", "attn_unet"])
    parser.add_argument("--epochs", type=int, default=100)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--lr", type=float, default=1e-4)
    parser.add_argument("--loss", default="focal", choices=["focal", "wce", "ce"])
    parser.add_argument("--patience", type=int, default=15)
    parser.add_argument("--data-root", default="./data/sen1floods11")
    parser.add_argument("--num-workers", type=int, default=4)
    parser.add_argument("--resume", default=None)
    parser.add_argument("--no-pretrain", action="store_true")
    args = parser.parse_args()
    train(args)
