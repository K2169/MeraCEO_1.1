const { AndroidConfig, withAndroidColorsNight } = require('expo/config-plugins');

module.exports = function withAndroidLauncherBackground(config) {
  return withAndroidColorsNight(config, (mod) => {
    // Expo's adaptive launcher XML references the same color in both UI modes.
    mod.modResults = AndroidConfig.Colors.assignColorValue(mod.modResults, {
      name: 'iconBackground',
      value: '#141C26',
    });
    return mod;
  });
};
