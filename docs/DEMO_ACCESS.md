# Demo access

The welcome screen can offer **Try demo as Business Owner** or **Try demo as Professional**. These use fictional, shared accounts with complete sample profiles; the owner has a sample business need. The API creates the accounts and issues normal app sessions, so the regular dashboards and routes are exercised without filling out onboarding.

The first demo session still opens the Terms consent screen. Demo sign-in does not record acceptance for the tester.

## Enablement

- Local API: demo login is enabled when `APP_ENV` is omitted or set to `development`, unless `NODE_ENV=production` and `APP_ENV` is omitted.
- Staging API: set `APP_ENV=staging` and `ENABLE_DEMO_LOGINS=true` in the staging service environment.
- Mobile app: the welcome screen checks the API's demo status and only shows the button when that API has demo login enabled. No mobile build flag is needed.
- Production API: demo login is always disabled when `APP_ENV=production`.

Demo accounts are shared, and their profile changes persist between sessions. The existing API demo cleanup command (`pnpm demo:remove` from `apps/api`) removes records marked as demo, including the demo accounts created by this flow.
