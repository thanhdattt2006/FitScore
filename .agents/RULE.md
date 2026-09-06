# Git Commit Rules

We follow the **Conventional Commits** specification strictly. All commits must be written in **professional English**.

## Format

```
<type>[optional scope]: <description>

[optional body]
```

## Allowed Types

- **feat**: A new feature
- **fix**: A bug fix
- **docs**: Documentation only changes (like this file)
- **style**: Changes that do not affect the meaning of the code (white-space, formatting, missing semi-colons, removing icons/UI tweaks without logic change, etc)
- **refactor**: A code change that neither fixes a bug nor adds a feature
- **perf**: A code change that improves performance
- **test**: Adding missing tests or correcting existing tests
- **chore**: Changes to the build process or auxiliary tools and libraries (e.g. project setup)

## Guidelines

1. The description must be in lowercase, written in the imperative mood (e.g., "add feature", not "added feature" or "adds feature").
2. No period at the end of the subject line.
3. Keep the subject line concise (under 50 characters if possible).
4. Use the body section if you need to explain _why_ a change was made and _how_ it differs from the previous implementation.

**Example**:
`refactor(ui): extract popup logic into modular components to adhere to SOLID`
`style: remove heavy SVG icons and transition to plain text for optimization`
`feat: integrate Gemini API for AI-based JD analysis`

## Sau khi hoàn thành 1 task đc giao hãy add và commit bằng tiếng Anh chuyên nghiệp, nếu task sau vẫn nằm trong scope thì hãy commit no-edit
