# Device services

Every device capability goes through one file here. The rest of the app never calls
`navigator.geolocation`, `getUserMedia`, `DeviceOrientationEvent`, `navigator.vibrate`,
`Notification` or `navigator.wakeLock` directly.

When the app moves to Capacitor, swap the body of each file for the matching plugin
(`@capacitor/geolocation`, `@capacitor/camera`, `@capacitor/motion`, `@capacitor/haptics`,
`@capacitor/local-notifications`, `@capacitor-community/keep-awake`, background geolocation)
and keep the exported signatures.
