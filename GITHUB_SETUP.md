# GitHub Repository Setup Guide

Follow these steps to create a public GitHub repository and push your Master Project:

## Step 1: Create a GitHub Repository

1. **Go to GitHub**: Visit [https://github.com](https://github.com) and sign in to your account

2. **Create New Repository**:
   - Click the "+" icon in the top right corner
   - Select "New repository"

3. **Repository Settings**:
   - **Repository name**: `barley-stomata-analysis` (or your preferred name)
   - **Description**: "Automated detection and analysis of stomata in barley leaf microscopy images using multiple ML models"
   - **Visibility**: Select **Public** ✅
   - **DO NOT** initialize with README, .gitignore, or license (we already have these)
   - Click "Create repository"

## Step 2: Connect Your Local Repository to GitHub

After creating the repository, GitHub will show you commands. Use these commands in PowerShell:

```powershell
# Navigate to your project directory
cd "C:\Users\david\Dropbox\My PC (DESKTOP-DG4SSRT)\Documents\Master Project"

# Add the remote repository (replace YOUR_USERNAME with your GitHub username)
git remote add origin https://github.com/YOUR_USERNAME/barley-stomata-analysis.git

# Rename branch to main (if needed)
git branch -M main

# Push your code to GitHub
git push -u origin main
```

## Alternative: Using SSH (if you have SSH keys set up)

```powershell
git remote add origin git@github.com:YOUR_USERNAME/barley-stomata-analysis.git
git branch -M main
git push -u origin main
```

## Step 3: Verify

After pushing, refresh your GitHub repository page. You should see all your files!

## Troubleshooting

### If you get authentication errors:
- GitHub no longer accepts passwords for HTTPS. You'll need to:
  1. Use a Personal Access Token (PAT) instead of your password
  2. Or set up SSH keys for authentication

### To create a Personal Access Token:
1. Go to GitHub Settings → Developer settings → Personal access tokens → Tokens (classic)
2. Generate new token (classic)
3. Select scopes: `repo` (full control)
4. Copy the token and use it as your password when pushing

### If you need to update the remote URL:
```powershell
git remote set-url origin https://github.com/YOUR_USERNAME/barley-stomata-analysis.git
```

## Next Steps

Once your repository is public:
- Add topics/tags: `machine-learning`, `computer-vision`, `stomata-analysis`, `pytorch`, `nextjs`
- Add a description
- Consider adding a LICENSE file
- Enable GitHub Pages if you want to host documentation

