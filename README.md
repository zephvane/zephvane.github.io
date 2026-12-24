# Zephvane site — GitHub Pages deploy

Static files in this folder are served at **https://zephvane.github.io** from the repository **zephvane/zephvane.github.io**:

| File | Live URL |
| --- | --- |
| `index.html` | https://zephvane.github.io/ |
| `privacy-policy.html` | https://zephvane.github.io/privacy-policy.html |
| `app-ads.txt` | https://zephvane.github.io/app-ads.txt |
| `icons/*.png` | https://zephvane.github.io/icons/... |

## 3-step push

1. **Get the repo.** Sign in to GitHub as `zephvane`, create a **public** repository named `zephvane.github.io` if it does not exist yet, then clone it:
   ```bash
   git clone https://github.com/zephvane/zephvane.github.io.git
   ```
2. **Copy these files into the repo root** (keep `icons/` as a subfolder) and commit:
   ```bash
   cp -r /workspace/android-games/launch/zephvane/site/* zephvane.github.io/
   cd zephvane.github.io && touch .nojekyll
   git add -A && git commit -m "Zephvane site, privacy policy, app-ads.txt" && git push origin main
   ```
3. **Turn on Pages and check.** In the repo go to **Settings → Pages**, set Source to **Deploy from a branch**, Branch **main**, folder **/ (root)**, Save. After a minute or two, open https://zephvane.github.io/, https://zephvane.github.io/privacy-policy.html and https://zephvane.github.io/app-ads.txt and confirm each loads.

## Before launch

- Edit `app-ads.txt`: replace `pub-XXXXXXXXXXXXXXXX` with the real AdMob Publisher ID and uncomment the line (see the instructions inside the file).
- Nothing has been pushed or published yet; pushing needs delux3's GitHub login and approval.
