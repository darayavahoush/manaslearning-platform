import os
from PIL import Image

SOURCE_DIR = "/Users/ananyasridhar/.gemini/antigravity/brain/08217f75-b151-4457-9d59-806b38e64437"
TARGET_DIR = "/Users/ananyasridhar/work/vaakbot/web/public/decor/iep"

ASSETS = [
    {
        "src": "collaborative_pediatric_clinical_studio_1794491752077.jpg",
        "basename": "iep-hero-clinical-studio",
        "title": "Collaborative Pediatric Clinical Studio",
        "role": "Hero banner for IEP & 60-Minute Session Planner Portal",
        "max_width": 1600,
    },
    {
        "src": "occupational_therapy_sensory_studio_png_1794491762639.jpg",
        "basename": "iep-discipline-ot",
        "title": "Occupational Therapy & Sensory Integration",
        "role": "Discipline Card & Preset Visual for OT / Sensory Regulation",
        "max_width": 1200,
    },
    {
        "src": "speech_language_pathology_editorial_1794491776341.jpg",
        "basename": "iep-discipline-slp",
        "title": "Speech-Language Pathology & Communicative Joy",
        "role": "Discipline Card & Preset Visual for SLP / Social Communication",
        "max_width": 1200,
    },
    {
        "src": "multisensory_remedial_learning_nook_1794491789642.jpg",
        "basename": "iep-discipline-sped",
        "title": "Special Education & Multisensory Literacy",
        "role": "Discipline Card & Preset Visual for Special Ed / Reading Remediation",
        "max_width": 1200,
    },
    {
        "src": "caregiver_partnership_conference_1794491805948.jpg",
        "basename": "iep-care-conference",
        "title": "Multidisciplinary Care Conference & Parent Partnership",
        "role": "Call Intelligence & Multi-Call Summaries Feature Banner",
        "max_width": 1400,
    },
    {
        "src": "pediatric_session_flow_illustration_1794491867850.jpg",
        "basename": "iep-session-flow",
        "title": "Active Session Flow & Sensory Motor Station",
        "role": "60-Minute Ready Session Plan & Data Sheet Header Banner",
        "max_width": 1400,
    },
]

os.makedirs(TARGET_DIR, exist_ok=True)

manifest_lines = [
    "# M.A.N.A.S Learning: IEP & Clinical Session Planner Asset Manifest",
    "",
    "All assets are crafted in the signature M.A.N.A.S editorial watercolor & gouache aesthetic (soft natural washes, visible cold-press paper grain, warm sage/honey/terracotta palette, non-clinical, dignified).",
    "",
    "| Asset | WebP Path | JPG Fallback | Dimensions | File Size (WebP) | Role |",
    "| :--- | :--- | :--- | :--- | :--- | :--- |",
]

for item in ASSETS:
    src_path = os.path.join(SOURCE_DIR, item["src"])
    if not os.path.exists(src_path):
        print(f"Warning: Source file {src_path} not found!")
        continue

    img = Image.open(src_path)
    # Convert RGBA or CMYK to RGB
    if img.mode in ("RGBA", "P"):
        img = img.convert("RGB")
    elif img.mode == "CMYK":
        img = img.convert("RGB")

    orig_w, orig_h = img.size
    max_w = item["max_width"]
    if orig_w > max_w:
        ratio = max_w / float(orig_w)
        new_h = int(float(orig_h) * ratio)
        img = img.resize((max_w, new_h), Image.Resampling.LANCZOS)
    
    final_w, final_h = img.size

    webp_filename = f"{item['basename']}.webp"
    jpg_filename = f"{item['basename']}.jpg"

    webp_path = os.path.join(TARGET_DIR, webp_filename)
    jpg_path = os.path.join(TARGET_DIR, jpg_filename)

    img.save(webp_path, "WEBP", quality=85, method=6)
    img.save(jpg_path, "JPEG", quality=85, optimize=True)

    webp_size_kb = os.path.getsize(webp_path) / 1024.0
    jpg_size_kb = os.path.getsize(jpg_path) / 1024.0

    print(f"Processed {item['basename']}: {final_w}x{final_h} -> WebP: {webp_size_kb:.1f} KB, JPG: {jpg_size_kb:.1f} KB")

    manifest_lines.append(
        f"| **{item['title']}** | `/decor/iep/{webp_filename}` | `/decor/iep/{jpg_filename}` | {final_w} × {final_h} px | {webp_size_kb:.1f} KB | {item['role']} |"
    )

manifest_lines.append("")
manifest_lines.append("## Usage in Next.js Components")
manifest_lines.append("```jsx")
manifest_lines.append("<picture>")
manifest_lines.append("  <source srcset=\"/decor/iep/iep-hero-clinical-studio.webp\" type=\"image/webp\" />")
manifest_lines.append("  <img src=\"/decor/iep/iep-hero-clinical-studio.jpg\" alt=\"Pediatric Clinical Studio\" className=\"w-full h-auto object-cover rounded-2xl\" />")
manifest_lines.append("</picture>")
manifest_lines.append("```")

manifest_path = os.path.join(TARGET_DIR, "ASSET_MANIFEST.md")
with open(manifest_path, "w") as f:
    f.write("\n".join(manifest_lines))

print(f"Manifest written to {manifest_path}")
