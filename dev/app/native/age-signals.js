// The Android side is native/android/AgeSignalsPlugin.java. A separate file, because imports run in order and hlnative.js needs it in place.
import { Capacitor, registerPlugin } from '@capacitor/core';
if (Capacitor.getPlatform() === 'android') registerPlugin('AgeSignals');
