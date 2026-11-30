# Stakeholder APK Build Plan

## Goal

Produce an installable Android APK for the stakeholder MVP walkthrough.

## Build configuration

- EAS profile: `preview` (internal distribution, APK output).
- API target: Render staging at `https://meraceo-api-staging.onrender.com`.
- Keep the local emulator `.env` value (`http://10.0.2.2:3000`) out of the stakeholder build.

## Steps

1. Confirm the EAS project and preview environment configuration.
2. Ensure the preview build receives the Render staging API URL.
3. Sync EAS's Android build number to the latest installed version and increment it for the new APK.
4. Start an EAS Android build with the `preview` profile.
5. Download the resulting APK and install it on the available emulator.
6. Verify cold launch and a basic sign-in/API-backed screen against staging.

## Acceptance

- EAS reports a successful Android APK build.
- The installed APK launches and uses the Render staging API.
- The build is reported with its EAS build link and APK artifact location.

## Limits

- This is an internal stakeholder APK, not a Play Store production release.
- Google sign-in on the APK still depends on the configured Android OAuth package and SHA-1 settings.

## Current status

- App API fallback and the `preview` EAS profile target Render staging.
- The first EAS cloud build completed and its APK was downloaded. The user approved the Expo source upload before the build started.

## Version correction discovered during verification

- Initial build `a6b98b74-83c7-4263-80de-9ed8848f6f5a` succeeded as versionCode 1, but the emulator has versionCode 3 and Android rejected it as a downgrade.
- Rebuild after syncing EAS's remote Android version to 3 and enabling preview auto-increment; target versionCode 4.
