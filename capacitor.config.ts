import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.dapurkatendjo.pos',
  appName: 'Dapoer Katendjo',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    cleartext: true,
    // Opsional: jika ingin APK langsung memuat web live/lokal (tanpa bundle statis),
    // hapus komentar baris di bawah dan isi alamat server Anda:
    // url: 'https://dapurkatenjo.my.id',
  },
  android: {
    allowMixedContent: true,
  },
};

export default config;
