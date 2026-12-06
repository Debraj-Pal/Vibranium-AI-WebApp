# 🚀 Vibranium AI - Production GitHub CI/CD Pipeline Guide

This documentation provides complete instructions for managing, operating, and configuring the automated GitHub Actions CI/CD workflows for **Vibranium AI**.

---

## 📑 Table of Contents
1. [Architecture Overview](#1-architecture-overview)
2. [Workflow Descriptions](#2-workflow-descriptions)
3. [Branch Strategy](#3-branch-strategy)
4. [GitHub Secrets Configuration](#4-github-secrets-configuration)
5. [How Automatic & Manual Builds Work](#5-how-automatic--manual-builds-work)
6. [How Releases & PWA Distribution Work](#6-how-releases--pwa-distribution-work)
7. [Troubleshooting & Debugging](#7-troubleshooting--debugging)

---

## 1. Architecture Overview

Vibranium AI uses a modern, high-speed **Web-first & Progressive Web App (PWA)** architecture. Every push is tested with strict TypeScript compiler checks and verified through automated production builds.

```
                      ┌────────────────────────┐
                      │    Push to GitHub      │
                      └───────────┬────────────┘
                                  │
         ┌────────────────────────┼────────────────────────┐
         ▼                        ▼                        ▼
 ┌───────────────┐        ┌───────────────┐        ┌───────────────┐
 │  quality.yml  │        │   build.yml   │        │  vercel.yml   │
 │ (Type check & │        │(Web Production│        │ (Auto Deploy  │
 │  Lint checks) │        │     Build)    │        │  Vercel Web)  │
 └───────────────┘        └───────────────┘        └───────────────┘
                                  │
                        [Tag: v1.0.0 created]
                                  │
                                  ▼
                          ┌───────────────┐
                          │  release.yml  │
                          │(Package Web & │
                          │  Publish Tag) │
                          └───────────────┘
```

---

## 2. Workflow Descriptions

All workflows are located inside `.github/workflows/`:

| File | Name | Trigger Events | Purpose |
| :--- | :--- | :--- | :--- |
| `quality.yml` | Quality Checks | `push` (all branches), `pull_request` | Validates TypeScript syntax (`tsc --noEmit`), audits dependencies, and verifies clean compilation. |
| `build.yml` | Web Production Build | `push` (`main`, `develop`), `workflow_dispatch` | Compiles full production bundle via Vite & esbuild, verifying `dist/` integrity. |
| `vercel.yml` | Vercel Deployment | `push` (`main`) | Deploys the application directly to Vercel production. |
| `release.yml` | Release Automation | `push` (tags `v*`), `workflow_dispatch` | Packages distribution web archives and publishes GitHub Release notes. |

---

## 3. Branch Strategy

- **`main`**: Production-ready branch. Deploys to live production environment.
- **`develop`**: Integration branch for pre-release testing.
- **`feature/*`**: Feature branches for isolated development.

---

## 4. GitHub Secrets Configuration

To configure required secrets in your GitHub repository:
1. Go to your repository on GitHub.
2. Click **Settings** > **Secrets and variables** > **Actions**.
3. Add the following secrets:

| Secret Name | Required By | Description |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | Server & Chat | Google Gemini AI API key |
| `VERCEL_TOKEN` | `vercel.yml` | Vercel personal access token |
| `VERCEL_ORG_ID` | `vercel.yml` | Vercel team/org identifier |
| `VERCEL_PROJECT_ID` | `vercel.yml` | Vercel project identifier |

---

## 5. How Automatic & Manual Builds Work

### Triggering a Manual Build via GitHub Actions
1. Open the repository on GitHub.
2. Click on the **Actions** tab.
3. In the left sidebar, select **Web Production Build** (or **Code Quality and Type Check**).
4. Click **Run workflow**, choose your branch (e.g., `main`), and click the green **Run workflow** button.

---

## 6. How Releases & PWA Distribution Work

### Creating a New Versioned Release
To publish an official release:
1. Create a Git tag and push it:
   ```bash
   git tag v1.0.2
   git push origin v1.0.2
   ```
2. Or trigger **Release and Tag Automation** manually from the Actions tab with a custom version tag (`v1.0.2`).
3. GitHub Actions will package the web assets into `vibranium-web-v1.0.2.zip` and publish a release page.

### Installing the App (PWA)
End users can install Vibranium AI directly without needing APKs:
- **Chrome / Edge (Desktop)**: Click the Install icon in the browser address bar or select `⋮ > Cast, save and share > Install Vibranium AI`.
- **Android (Chrome)**: Tap `⋮ > Add to Home screen` or `Install app`.
- **iOS (Safari)**: Tap `Share > Add to Home Screen`.

---

## 7. Troubleshooting & Debugging

- **Type Check Failures**: Run `npx tsc --noEmit` locally before committing to catch TypeScript issues early.
- **Production Build Issues**: Run `npm run build` locally to verify bundling and asset generation.
- **Node.js Compatibility**: Workflows run on Node.js 22.x (`>=22.0.0`).
