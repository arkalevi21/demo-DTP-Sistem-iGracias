# Workspace Agent Guidelines

## UI/UX Design Standards
- Skill `ui-ux-pro-max` tersedia di `.agents/skills/ui-ux-pro-max/SKILL.md`. Hanya baca dan terapkan skill ini **jika diminta secara eksplisit oleh pengguna**.
- Skill `frontend-design` tersedia di `.agents/skills/frontend-design/SKILL.md`. Hanya baca dan terapkan skill ini **jika diminta secara eksplisit oleh pengguna** (misal: "gunakan skill frontend-design", "terapkan frontend-design", dsb.).

## Anti-Pattern / Blacklisted UI Styles
- **DILARANG keras** membuat badge, pill, chip, atau label metadata dengan **latar belakang pastel berwarna** (seperti `bg-red-50`, `bg-blue-50`, `bg-emerald-50`, `bg-amber-50`, `bg-purple-50`, atau `bg-brand-red/10`) dipasangkan dengan border & teks berwarna sewarna.
- **Standar pengganti yang wajib dipakai**:
  - Jika memakai pill/border dan teks berwarna: gunakan latar putih/netral bersih (`bg-white text-[#D6001C] border border-red-300`, `bg-white text-blue-700 border border-blue-300`, `bg-white text-emerald-700 border border-emerald-300`) tanpa latar pastel.
  - Untuk label bidang, hari (`Rabu`/`Kamis`), kategori, atau metadata baris netral: gunakan teks tipografi netral bersih (`text-neutral-600 font-medium` terpisah middot `•`, atau chip datar netral `bg-neutral-100 text-neutral-700` tanpa border berwarna).
