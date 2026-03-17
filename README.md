# ✉ MailForge — HTML Email Creator

A Node.js drag-and-drop email builder with live preview, image uploads, file attachments, and HTML export.

![Node.js](https://img.shields.io/badge/Node.js-18+-green)
![Express](https://img.shields.io/badge/Express-4.x-blue)

---

## Features

- **Drag & Drop Builder** — 9 block types: Heading, Text, Image, Button, Divider, Spacer, Two Columns, Social Links, Raw HTML
- **Live Preview** — Desktop (600px) and Mobile (375px) responsive preview
- **Image Uploads** — Upload images to server or paste external URLs
- **File Attachments** — Drag-and-drop any file type as email attachments
- **HTML Export** — Copy to clipboard or download email-compatible HTML
- **Auto-Save** — Project state saved to server automatically
- **Undo Support** — Up to 40 levels of undo
- **Email Settings** — Background color, content width, font family

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Start the server
npm start

# 3. Open in browser
#    → http://localhost:3000
```

## Project Structure

```
mailforge/
├── server.js              # Express server — routes, API, HTML generation
├── package.json
├── views/
│   └── editor.ejs         # Main editor template
├── public/
│   ├── css/
│   │   └── style.css      # Dark theme styles
│   └── js/
│       └── app.js         # Client-side drag & drop, block management
├── uploads/               # Uploaded images & attachments (auto-created)
└── exports/               # Generated exports (auto-created)
```

## API Endpoints

| Method | Route | Description |
|--------|-------|-------------|
| `GET` | `/` | Redirects to new editor project |
| `GET` | `/editor/:id` | Opens editor for a project |
| `POST` | `/api/projects/:id/save` | Save blocks & settings |
| `GET` | `/api/projects/:id` | Load project state |
| `POST` | `/api/upload/image` | Upload image (multipart) |
| `POST` | `/api/upload/attachments` | Upload attachments (multipart) |
| `DELETE` | `/api/upload/:filename` | Delete uploaded file |
| `POST` | `/api/generate-html` | Generate email HTML |
| `POST` | `/api/download-html` | Download email as .html file |

## Configuration

Set the port via environment variable:

```bash
PORT=8080 npm start
```

### Email Sending (Optional)

To enable test email sending, integrate your preferred provider in `server.js` at the `/api/send-test` endpoint. Compatible with:

- **Nodemailer** (SMTP)
- **SendGrid**
- **Mailgun**
- **AWS SES**

## Tech Stack

- **Backend:** Node.js, Express, EJS, Multer
- **Frontend:** Vanilla JS, CSS Grid, Drag & Drop API
- **No build step required** — runs directly with Node.js

## License

MIT
