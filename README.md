<div align="center">

<img src="./docs/images/cognidev-logo.png" width="110" height="110" alt="CogniDev Logo" style="border-radius: 26px; box-shadow: 0 16px 40px rgba(56, 189, 248, 0.25);" />

# ⚡️ CogniDev
### AI-Powered Developer Command Center & Cockpit for macOS

<p align="center">
  <strong>Dasturchilar uchun chalg'itmaydigan, mahalliy (local-first) boshqaruv markazi: o'zbekcha ovozli AI standup, loyihalar va vazifalar oqimi, Git tahlili hamda chuqur fokus vositalari.</strong>
</p>

[![Tauri v2](https://img.shields.io/badge/Tauri-v2.0-24C8D8?style=flat-square&logo=tauri&logoColor=white)](https://tauri.app/)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![Rust](https://img.shields.io/badge/Rust-Backend-DEA584?style=flat-square&logo=rust&logoColor=black)](https://www.rust-lang.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![SQLite](https://img.shields.io/badge/SQLite-WAL%20Local-003B57?style=flat-square&logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![Platform](https://img.shields.io/badge/Platform-macOS%20Native-000000?style=flat-square&logo=apple&logoColor=white)](https://apple.com/)
[![CI](https://github.com/Farhodoff/CogniDev/actions/workflows/ci.yml/badge.svg)](https://github.com/Farhodoff/CogniDev/actions/workflows/ci.yml)
[![Website](https://img.shields.io/badge/Website-Live%20Showcase-38bdf8?style=flat-square&logo=safari&logoColor=white)](https://farhodoff.github.io/CogniDev/)
[![License](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)

<br />

<img src="./docs/images/cognidev-hero-showcase.png" alt="CogniDev macOS Desktop Interface" width="100%" style="border-radius: 14px; box-shadow: 0 20px 50px rgba(0,0,0,0.6);" />

<br />
</div>

---

## 🎙️ O'zbek Tili STT Modelini O'rnatish (2 xil usul)

CogniDev mahalliy ovozli yozuv va nutqni matnga aylantirish (STT) uchun **whisper.cpp** dvigateli hamda o'zbek tiliga moslashtirilgan **`rubaiSTT v2 medium`** modelidan (`ggml-rubaistt.bin` — ~785 MB) foydalanadi.

Har bir foydalanuvchi o'ziga qulay usulni tanlashi mumkin:

### 1-usul: GitHub Releases orqali tayyor ilovani yuklab olish (Tavsiya etiladi)
Eng oson yo'li — loyihaning Releases bo'limidan tayyor macOS paketini (`.dmg`) yuklab olish. Bunda barcha modellar va sozlamalar tayyor holda biriktirilgan bo'ladi:
* 📦 **[CogniDev GitHub Releases Sahifasi](https://github.com/Farhodoff/CogniDev/releases)**

---

### 2-usul: Modelni alohida yuklab olish (Mustaqil o'rnatish yoki Development)
Agar loyihani manba kodidan (`git clone`) ishlatayotgan bo'lsangiz yoki model faylini alohida yuklab olmoqchi bo'lsangiz:

* **⚡️ To'g'ridan-to'g'ri yuklab olish havolasi (Direct Download):**  
  [ggml-rubaistt.bin (GitHub Release - 785 MB)](https://github.com/MuhammadMirrr/uzbek-dictation/releases/download/v1.0/ggml-rubaistt.bin)
* **🤗 Hugging Face sahifasi (Asl model):**  
  [islomov/rubaistt_v2_medium](https://huggingface.co/islomov/rubaistt_v2_medium)

**Terminal orqali 1 qatorlik tezkor yuklab olish buyrug'i:**
```bash
mkdir -p ~/.cognidev/models
curl -L -o ~/.cognidev/models/ggml-rubaistt.bin \
  https://github.com/MuhammadMirrr/uzbek-dictation/releases/download/v1.0/ggml-rubaistt.bin
```

> **Eslatma:** Ilova modelni avtomatik ravishda `~/.cognidev/models/ggml-rubaistt.bin` yoki `~/rubai-stt/models/ggml-rubaistt.bin` yo'llaridan topib ishga tushiradi.

---

## 🌟 To'liq Imkoniyatlar & Modullar (All Features)

### 1. 🎙️ Mahalliy O'zbekcha Ovozli Standup & AI Meetings
Ovoz bilan fikrlarni, rejalarni va kundalik hisobotlarni yozish. Ovoz va Ollama orqali AI tahlili mahalliy qurilmada ishlaydi. Bulutli AI faqat Settings’dagi aniq rejim va har bir funksiya uchun tasdiqdan keyin ishlaydi; provider API kalitlari qo‘shilsa, tasdiqlangan prompt maydonlari tanlangan cloud provider’ga yuboriladi.

<div align="center">
  <img src="./docs/images/cognidev-voice-standup.png" alt="CogniDev Ovozli Standup Modali" width="94%" style="border-radius: 12px; margin: 16px 0;" />
</div>

* **Sozlanadigan 3 bosqichli standup**: Settings → Standup bo'limida ertalab, tushlik va kechki sessiyani alohida yoqish/o'chirish, vaqt, hafta kunlari va 30 daqiqalik Snooze sozlanadi. Mavjud foydalanuvchilar uchun boshlang'ich qiymatlar `10:00`, `14:00`, `22:00`.
* **Avtomatik qoralama**: kuzatiladigan Git repolaridagi joriy foydalanuvchi commitlari, vazifalar, blockerlar va faol Learning Goal'lar asosida deterministik matn tuziladi. Qoralama faqat **Saqlash** bosilganda saved bo'ladi.
* **DailyChecklist** morning/evening standup ichida ham ko'rinadi va dashboard bilan bir xil manbadan foydalanadi; saqlangan sessiyada bajarilgan/jami va streak qisqacha yoziladi.
* **AI Murabbiy ovozli savollari**: ovozli STT ishlamasa, matn bilan davom etish mumkin. "Silliqlash" bulutli AI'ga yuborishdan oldin commit xabarlari va task nomlari haqida bir martalik maxfiylik tasdig'ini so'raydi; mahalliy provider ishlatilsa, ma'lumot qurilmadan chiqmaydi.

### 2.6. Lokal AI (Ollama) va maxfiylik

Settings → AI Providers → Local AI bo‘limida default manzil `http://127.0.0.1:11434`. Ollama o‘rnatilmagan bo‘lsa, uni [ollama.com](https://ollama.com) saytidan o‘rnating va masalan `ollama run llama3.2` buyrug‘i bilan modelni foydalanuvchi o‘zi yuklasin. CogniDev avtomatik model yuklab olmaydi. Host faqat `127.0.0.1`, `localhost` yoki `::1` bo‘lishi mumkin.

Yangi o‘rnatishda **Faqat mahalliy** rejim ishlatiladi. **Mahalliy, keyin bulut** yoki **Bulut** rejimi tanlansa ham, bulutga yuborishdan oldin funksiya va yuboriladigan maydonlar ko‘rsatiladi. AI maxfiylik jurnali faqat funksiya/provider/maydon nomlarini saqlaydi, prompt matnini saqlamaydi va backup’ga kirmaydi.

### 2.5. Vazifa ↔ Git commit bog'lanishi va vaqt hisobi
Task raqamlari mavjud task ID'larini o'zgartirmasdan barqaror ravishda beriladi. Commit xabaridagi `#12`, `closes #12`, `fixes #12`, `refs #12` yoki `task-12` branch naqshi task bilan avtomatik bog'lanishi mumkin. Faqat lokal repodagi `git config user.email` bilan mos commitlar olinadi. `closes/fixes` taskni avtomatik yopmaydi — ilova avval **Yopilsinmi?** tasdig'ini ko'rsatadi.

`⌘P` Pomodoro/Deep Work sessiyasini ixtiyoriy taskga bog'laydi. Sessiya tugaganda, to'xtatilganda yoki ilova yopiq paytda yakunlanganda local `time_entries` yozuvi saqlanadi; ochiq sessiya keyingi ishga tushishda tiklanadi. Qo'lda vaqt qo'shish mumkin. Bu funksiya faqat ilova ichidagi timer vaqtini hisoblaydi: ekran, boshqa ilovalar yoki foydalanuvchi faoliyati kuzatilmaydi.
* **AI Meetings (Uchrashuvlar audio yozuvi & tahlili)**:
  * Uchrashuvlarni bevosita mikrofondan yozib olish yoki audio fayl (`.wav`, `.mp3`, `.m4a`) yuklash.
  * To'liq avtomatik transkript, asosiy konspekt va bajarilishi kerak bo'lgan vazifalar (Action Items) ekstraksiyasi.

---

### 2. 📂 Loyihalar Portfeli & AI Git Inspector (`⌘J`)
Dasturchining barcha faol repositoriyalarini va rivojlanish progressini bir joyda boshqarish.

<div align="center">
  <img src="./docs/images/cognidev-projects-showcase.png" alt="Loyihalar Portfeli" width="94%" style="border-radius: 12px; margin: 16px 0;" />
</div>

* **Loyihalar boshqaruvi**: Har bir loyiha uchun progress bar (0–100%), stek teglari (`#Rust`, `#Tauri`, `#React`, `#Next.js`, `#Docker`, `#Go` va h.k.) hamda bog'langan vazifalar hisobi.
* **Git Inspector & AI Commit Generator (`⌘J`)**:
  * Mahalliy Git repozitoriyasidagi o'zgargan fayllar va diff tahlili.
  * Xalqaro Conventional Commits (`feat(...)`, `fix(...)`, `refactor(...)`) standarti bo'yicha aniq commit xabarlarini bitta tugma bilan yaratish va xavfsiz commit qilish.

<div align="center">
  <img src="./docs/images/cognidev-git-inspector.png" alt="Git Repozitoriy & AI Commit Generator" width="94%" style="border-radius: 12px; margin: 16px 0;" />
</div>

---

### 3. 📋 Vazifalar Oqimi (Task Stream), Inbox & Resolution Editor
Oddiy va chalg'itmaydigan vazifalar boshqaruvi:

* **Inbox (Kiruvchi quti)**: Xom g'oyalar, shoshilinch fikrlar va qaydlarni bir zumda yozib qoldirish (Triage).
* **Task Stream**: Holatlar (`Todo`, `In Progress`, `Blocked`, `Done`) va ustuvorliklar bo'yicha filtrlash (`P0 Blocker`, `High`, `Medium`, `Low`).
* **Resolution Editor**: Har bir vazifa uchun texnik yechim tafsilotlari, muammo ildizi (Root Cause) va kod parchalarini saqlash.

---

### 4. 📅 Kalendar & Vaqt Bloklari (Calendar Workspace)
Muhandislik vaqtingizni aniq rejalashtiring:
* Kunlik va haftalik vazifalar taqvimi.
* Deadlinelar, sprint muddatlari va Deep Work (uzluksiz kod yozish) bloklarini ko'rgazmali kuzatish.

---

### 5. 📝 Notion-uslubidagi Texnik Qaydlar (Notes Workspace)
* Texnik arxitektura hujjatlari, dasturlash qaydlari va muammolarni bartaraf etish qo'llanmalari.
* Markdown sintaksisi, sintaksis yorug'lantirish (syntax highlighting) va tezkor qidiruv.

---

### 6. 🎓 Texnologik Roadmap & O'rganish Jurnali (Learning)
Dasturchining professional o'sish xaritasi:
* Frontend, Backend, AI/ML, DevOps va yangi dasturlash tillari bo'yicha interaktiv bosqichli xaritalar.
* O'rganilgan mavzular, o'qilgan maqolalar va sertifikatlar progressini qayd etish.

---

### 7. 💡 G'oyalar Inkubatori (Ideas Workspace)
* Yangi startup, open-source yoki pet-project g'oyalarini to'plash.
* G'oyaning dolzarbligi, murakkablik darajasi va talab qilinadigan texnologiyalar teglari.

---

### 8. 🔥 Odatlar Nazorati & Consistency (Habit Tracker)
Dasturchining kunlik intizomini shakllantirish:
* Odatlar ro'yxati (masalan, *Code Review*, *LeetCode / Algoritm*, *Texnik kitob o'qish*, *Jismoniy mashq*).
* Kunlik bajarilishini belgilash, streak hisoblagichi va haftalik faollik issiqlik xaritasi (consistency heatmaps).

---

### 9. 📊 Hisobotlar va AI Haftalik Murabbiy (Reports & Retro)
* **Weekly Engineering Review**: Hafta davomida bajarilgan vazifalar, kechiktirilgan ishlar va sarflangan vaqt balansi.
* **AI Coach Tavsiyalari**: Kod tezligini oshirish, to'siqlarni yechish va sprint samaradorligini tahlil qilish.

---

### 10. 🔗 Dasturchi Resurslari & Havolalar Bazasi (Links)
* Tez-tez ishlatiladigan API hujjatlari, GitHub repo havolalari, server panellari va dasturlash vositalarini bir joyda saqlash va qidirish.
* Teglar va toifalar bo'yicha tartiblash.

---

### 11. 👥 Team Cockpit (Jamoaviy Standup)
* Jamoa a'zolari bilan sprint maqsadlari, joriy fokuslar va P0 to'siqlarni sinxronlashtirish.

---

### 12. 🏷️ Maydonlar (Spaces Konteksti)
Hayotingiz va ishingizni aniq chegaralarga ajrating:
* `💼 Work / Backend` — Asosiy ish va backend vazifalari.
* `🧠 AI & ML` — Neyrotarmoqlar va modellar ustida tajribalar.
* `🎓 Education & Study` — Yangi texnologiyalar va til o'rganish.
* `👤 Personal` — Shaxsiy ishlar va maqsadlar.
* *(Yangi shaxsiy maydonlarni xohlagan rang va ikonka bilan yaratish mumkin)*.

---

### 13. ⚡️ Klaviatura Yorliqlari & Chuqur Fokus Vositalari
* **Spotlight HUD (`⌘K`)**: Raycast/Alfred uslubidagi global tezkor buyruqlar va vazifalar qidiruvi.
* **Pomodoro & Deep Work taymeri (`⌘P`)**: Chalg'imasdan ishlash, orqa fon muhiti va ish vaqti hisobi.
* **AI Rubber Duck Debugger (`⌘D`)**: Kod xatoliklarini tushuntirish va muammoli joylarni aniqlash bo'yicha AI suhbatdoshi.
* **📡 Real-Time Metrics Push API**: `/api/v1/metrics` orqali tashqi skriptlardan ilovaga jonli metrikalarni yuborish imkoniyati.
* **📊 Haftalik Hisobot Eksporti (Excel / TXT)**: Haftalik bajarilgan vazifalar, to‘siqlar, fokus statistikasi va AI tahlilini bir zumda Microsoft Excel (`.csv`, UTF-8 BOM) yoki Matn (`.txt`) ko‘rinishida yuklab olish.
* **🔒 100% Local-First Maxfiylik**: Barcha ma'lumotlar mahalliy SQLite WAL bazasida saqlanadi. Istalgan paytda JSON orqali to'liq zaxira (Backup / Export) olish mumkin.

---

## 🔐 Local Metrics API

CogniDev metrics serveri faqat `127.0.0.1` interfeysida ishlaydi va default `8787` portdan foydalanadi. Port va tokenni AI Providers/Settings oynasidagi **Local Metrics API** bo‘limidan ko‘rish yoki o‘zgartirish mumkin. Port o‘zgarishi ilova qayta ishga tushirilgandan keyin kuchga kiradi; port band bo‘lsa ilova aniq xato bilan ishga tushmaydi.

Har bir so‘rov `Authorization: Bearer <token>` headerini talab qiladi. Endpointlar:

- `GET /api/v1/metrics` — joriy metrics snapshot.
- `PUT /api/v1/metrics/:id` — metrics yangilash.

Misol:

```bash
TOKEN='Settings oynasidagi metrics token'
curl -sS http://127.0.0.1:8787/api/v1/metrics \\
  -H "Authorization: Bearer $TOKEN"

curl -sS -X PUT http://127.0.0.1:8787/api/v1/metrics/demo \\
  -H "Authorization: Bearer $TOKEN" \\
  -H 'Content-Type: application/json' \\
  --data '{"progressBar":{"percentage":42,"label":"Sprint"}}'
```

Noto‘g‘ri yoki yo‘q token `401`, noto‘g‘ri JSON/field type `400`, 1 MiB dan katta body `413`, rate limit oshsa `429` qaytaradi.

---

## ⌨️ Asosiy Klaviatura Yorliqlari (Hotkeys)

| Tugmalar | Vazifasi | Qayerda ishlaydi |
|---|---|---|
| `⌘K` / `Ctrl+K` | Spotlight buyruqlar paneli va tezkor qidiruv | Global |
| `⌘J` | CogniDev AI Assistant Drawer (O‘ng panel) | Asosiy oyna |
| `⌘P` | Pomodoro & Deep Work fokus taymeri oynasi | Asosiy oyna |
| `⌘D` | AI Rubber Duck Debugger (Muammolarni tahlil qilish) | Asosiy oyna |
| `⌘G` | GitHub Hub & AI Task Synthesizer oynasi | Asosiy oyna |
| `⌘⇧␣` (`Cmd+Shift+Space`) | macOS Menu Bar Spotlight Tezkor Qayd (Quick Capture) | Global OS |
| `Esc` | Ochiq modal yoki panelni yopish | Global |

---

## 🔄 2-bosqich soddalashtirish va ma'lumot migratsiyasi

Eski modullar ma'lumotni yo'qotmasdan yangi oqimlarga birlashtiriladi:

- **Ideas → Inbox**: g'oyalar `#idea` tegi bilan vazifaga aylanadi; stack, holat, tavsif va ichki tasklar migration metadata ichida saqlanadi.
- **Links → Notes**: havolalar `#link` tegi bilan qaydga aylanadi; URL, toifa, teglar va tavsif saqlanadi hamda Notes preview'da bosiladigan havola bo'lib ko'rinadi.
- **Habits → Daily Checklist**: odatlar Dashboard checklistida ko'rinadi; tarix va streak `localStorage`da saqlanadi.
- **Roadmap → Learning Goal**: roadmaplardan Learning Goal yaratiladi; tasklar goal bilan bog'lanishi va haftalik hisobotda kuzatilishi mumkin.
- **Team Cockpit**: Settings → Experimental bo'limidagi `cognidev.experimental.teamCockpit` flag orqali yoqiladi.

Migrationlar idempotent: `cognidev-migration:*` barqaror ID va bir martalik `cognidev.simplification.v1.completed` markeridan foydalanadi. Eski SQLite jadvallari saqlanadi; migration SQL faqat `CREATE TABLE IF NOT EXISTS`, `ALTER TABLE ... ADD COLUMN` va qidiruv indekslarini qo'shadi.

---

## 🛠 Texnologik Stek

| Qism | Texnologiya | Izoh |
|---|---|---|
| **Platforma** | [Tauri v2](https://tauri.app/) (Rust) | Xavfsiz, yengil (~15MB) va mahalliy macOS konteyneri |
| **Frontend** | [React 19](https://react.dev/) + [TypeScript](https://www.typescriptlang.org/) | Zamonaviy va qat'iy turlashtirilgan interfeys |
| **Holat boshqaruvi** | [Zustand](https://github.com/pmndrs/zustand) | Tezkor, reaktiv holat menejmenti |
| **STT Dvigateli** | [whisper.cpp](https://github.com/ggerganov/whisper.cpp) + [rubaiSTT v2](https://huggingface.co/islomov/rubaistt_v2_medium) | O'zbek tili uchun 100% oflayn nutqni matnga aylantirish |
| **Ma'lumotlar bazasi** | [SQLite](https://www.sqlite.org/) (WAL mode) | Barcha ma'lumotlar faqat kompyuteringizda saqlanadi |
| **Dizayn** | [Tailwind CSS](https://tailwindcss.com/) | macOS Obsidian Dark mavzusi va mikro-animatsiyalar |

---

## 🚀 Ishga Tushirish (Development)

### Talablar:
* **Node.js** (v18.0 yoki undan yangi)
* **Rust** & Cargo (`curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`)
* **macOS** 12 Monterey yoki undan yangi

```bash
# 1. Repozitoriyni klonlash
git clone https://github.com/Farhodoff/CogniDev.git
cd CogniDev

# 2. Bog'liqliklarni o'rnatish
npm install

# 3. Modelni yuklab olish
mkdir -p ~/.cognidev/models
curl -L -o ~/.cognidev/models/ggml-rubaistt.bin \
  https://github.com/MuhammadMirrr/uzbek-dictation/releases/download/v1.0/ggml-rubaistt.bin

# 4. Desktop ilovani dev rejimida ishga tushirish
npm run tauri dev
```

### Production Build:
Native macOS `.dmg` paketini yaratish uchun:
```bash
npm run tauri build
```

---

## 📄 Litsenziya

**MIT License** asosida tarqatiladi. Yaratuvchi: [Farhod](https://github.com/Farhodoff).
