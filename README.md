# ✉ MailForge — HTML Email Creator

Drag-and-drop email builder deployable to **Vercel Free Tier** with zero configuration.

## Deploy to Vercel

```bash
# Option 1: Vercel CLI
npm i -g vercel
vercel

# Option 2: GitHub
# Push this folder to a GitHub repo, then import it at vercel.com/new
```

That's it. No environment variables, no database, no build step.

## Architecture (Vercel-Compatible)

This project is designed for Vercel's free tier constraints:

- **No filesystem writes** — Vercel has a read-only filesystem
- **No Express server** — Uses static file serving + optional serverless functions
- **No database required** — localStorage for auto-save, JSON export for project files
- **Images as base64** — Encoded client-side, no upload server needed
- **Attachments in-memory** — Stored in browser session

### File Structure

```
mailforge/
├── vercel.json          # Vercel routing config
├── package.json         # No dependencies needed
├── api/
│   └── generate-html.js # Optional serverless function
└── public/              # Static files (served directly)
    ├── index.html       # Main app
    ├── css/style.css    # Styles
    └── js/app.js        # Client-side logic
```

## Features

- 9 block types: Heading, Text, Image, Button, Divider, Spacer, Columns, Social, Raw HTML
- Drag & drop from sidebar + reorder on canvas
- Live preview (desktop 600px / mobile 375px)
- Image upload (base64) or external URL
- File attachments (in-memory)
- Copy HTML / Download .html
- Save/Load project as JSON file
- Auto-save to localStorage
- 40-level undo
- Dark theme UI
