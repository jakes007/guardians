# Guardians

Guardians is being shaped into a club darts experience. This implementation pass is limited to a visual review of the cinematic intro and responsive sign-in/sign-up screens.

Authentication, league data, fixtures, scoring, rankings, and external services are intentionally not connected. Form entries stay in the browser.

## Run the UI preview

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. The root route plays the intro. `/auth` opens sign-in and `/auth?mode=signup` opens registration.

## Project direction

- [Design direction](DESIGN.md)
- [Typography](docs/TYPOGRAPHY.md)
- [Club workflow brief](docs/PRODUCT_BRIEF.md)
- [Security baseline](docs/SECURITY.md)
- [Brand and landing page direction](docs/BRAND_AND_LANDING_PAGE.md)
- [Authentication mockup](mockups/auth-pages.html)
- [Project instructions](AGENTS.md)
- [RC's Frontend Skill](.agents/skills/rcs-frontend/SKILL.md)
