const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

/**
 * Lets an NFC tag that holds a return:// link open the app. The tag only contains the
 * link. The person writes it once with any NFC app.
 */
module.exports = (config) =>
  withAndroidManifest(config, (c) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(c.modResults);
    const ACTION = 'android.nfc.action.NDEF_DISCOVERED';
    const filters = (activity['intent-filter'] ?? []).filter((f) => !f.action?.some((a) => a.$['android:name'] === ACTION));
    activity['intent-filter'] = [
      ...filters,
      {
        action: [{ $: { 'android:name': ACTION } }],
        category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }],
        data: [{ $: { 'android:scheme': 'return' } }],
      },
    ];
    return c;
  });
