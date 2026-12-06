## Summary

<!-- One paragraph describing what this PR does and why. -->

## Changes

<!-- Bullet list of the main changes. -->

## Checklist

- [ ] `npm run lint` passes with zero errors
- [ ] `npm run typecheck` passes with zero errors
- [ ] `npm run test` passes
- [ ] All new user-facing strings are added to both `messages/ar.json` and `messages/en.json`
- [ ] No hardcoded text in components (all strings go through `useTranslations`)
- [ ] No secrets, API keys, or `.env.local` values are present in this diff
- [ ] New DB columns/tables have RLS policies
- [ ] New admin actions have server-side permission checks and audit log entries
- [ ] New external integrations go through a provider interface with a mock
- [ ] Money values are stored and computed as integers (piastres)
- [ ] CSS uses logical properties only (no `margin-left` / `padding-right`)
- [ ] Accessibility: interactive elements have labels, focus is managed in dialogs

## Testing

<!-- Describe how you tested this. What scenarios did you check? -->

## Related Issues

<!-- Closes #NNN -->
