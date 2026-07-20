from __future__ import annotations

import os
import sys
import threading
from pathlib import Path
from typing import Any

from PIL import Image


class CatVTONEngine:
    """Thin wrapper around the official CatVTON repository.

    The official repository and checkpoints are intentionally not bundled. Point
    CATVTON_REPO_DIR to a clone of https://github.com/Zheng-Chong/CatVTON.
    CatVTON is CC BY-NC-SA 4.0 and therefore suitable only for non-commercial
    testing unless you obtain separate permission.
    """

    def __init__(self) -> None:
        self.repo_dir = Path(os.getenv("CATVTON_REPO_DIR", Path(__file__).parent / "vendor" / "CatVTON")).resolve()
        self.base_model = os.getenv("CATVTON_BASE_MODEL", "booksforcharlie/stable-diffusion-inpainting")
        self.resume_path = os.getenv("CATVTON_RESUME_PATH", "zhengchong/CatVTON")
        self.device = os.getenv("CATVTON_DEVICE", "cuda")
        self.precision = os.getenv("CATVTON_PRECISION", "bf16")
        self.width = int(os.getenv("CATVTON_WIDTH", "768"))
        self.height = int(os.getenv("CATVTON_HEIGHT", "1024"))
        self.steps = int(os.getenv("CATVTON_STEPS", "40"))
        self.guidance = float(os.getenv("CATVTON_GUIDANCE", "2.5"))
        self._lock = threading.Lock()
        self._loaded = False
        self._pipeline: Any = None
        self._automasker: Any = None
        self._mask_processor: Any = None
        self._torch: Any = None
        self._resize_and_crop: Any = None
        self._resize_and_padding: Any = None

    @property
    def loaded(self) -> bool:
        return self._loaded

    def validate(self) -> None:
        if not self.repo_dir.exists():
            raise RuntimeError(f"CatVTON repo topilmadi: {self.repo_dir}")
        if not (self.repo_dir / "model" / "pipeline.py").exists():
            raise RuntimeError("CATVTON_REPO_DIR rasmiy CatVTON papkasiga ishora qilmayapti")

    def load(self) -> None:
        with self._lock:
            if self._loaded:
                return
            self.validate()
            if str(self.repo_dir) not in sys.path:
                sys.path.insert(0, str(self.repo_dir))

            import torch
            from diffusers.image_processor import VaeImageProcessor
            from huggingface_hub import snapshot_download
            from model.cloth_masker import AutoMasker
            from model.pipeline import CatVTONPipeline
            from utils import init_weight_dtype, resize_and_crop, resize_and_padding

            if self.device.startswith("cuda") and not torch.cuda.is_available():
                raise RuntimeError("CUDA topilmadi. CatVTON uchun NVIDIA GPU va CUDA kerak.")

            repo_path = snapshot_download(repo_id=self.resume_path)
            self._pipeline = CatVTONPipeline(
                base_ckpt=self.base_model,
                attn_ckpt=repo_path,
                attn_ckpt_version="mix",
                weight_dtype=init_weight_dtype(self.precision),
                use_tf32=True,
                device=self.device,
            )
            self._mask_processor = VaeImageProcessor(
                vae_scale_factor=8,
                do_normalize=False,
                do_binarize=True,
                do_convert_grayscale=True,
            )
            self._automasker = AutoMasker(
                densepose_ckpt=os.path.join(repo_path, "DensePose"),
                schp_ckpt=os.path.join(repo_path, "SCHP"),
                device=self.device,
            )
            self._torch = torch
            self._resize_and_crop = resize_and_crop
            self._resize_and_padding = resize_and_padding
            self._loaded = True

    def generate(self, person_path: Path, garment_path: Path, output_path: Path, cloth_type: str, seed: int) -> Path:
        self.load()
        with self._lock:
            person = Image.open(person_path).convert("RGB")
            garment = Image.open(garment_path).convert("RGB")
            person = self._resize_and_crop(person, (self.width, self.height))
            garment = self._resize_and_padding(garment, (self.width, self.height))
            mapped_type = {
                "upper": "upper",
                "lower": "lower",
                "overall": "overall",
                "Ko‘ylak": "overall",
                "Kofta": "upper",
                "Kostyum": "overall",
                "Shim": "lower",
                "Yubka": "lower",
            }.get(cloth_type, "upper")
            mask = self._automasker(person, mapped_type)["mask"]
            mask = self._mask_processor.blur(mask, blur_factor=9)
            generator = self._torch.Generator(device=self.device).manual_seed(seed)
            result = self._pipeline(
                image=person,
                condition_image=garment,
                mask=mask,
                num_inference_steps=self.steps,
                guidance_scale=self.guidance,
                generator=generator,
            )[0]
            output_path.parent.mkdir(parents=True, exist_ok=True)
            result.save(output_path, quality=95)
            return output_path
