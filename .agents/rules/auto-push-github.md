# Auto-commit and push to GitHub after verified edits

After completing code or configuration changes in this workspace:
1. Run the appropriate verification checks (e.g. `node --check` on modified JS files, verification scripts, or HTTP checks) to confirm nothing is broken.
2. Stage only the intended project files (never stage secrets, `.env` files, or API keys).
3. Commit with a clear descriptive message and push directly to `origin main` (`git push origin main`).
4. Report the commit hash and push status in the final response.
