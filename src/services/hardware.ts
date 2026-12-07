import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as FS from 'expo-file-system/legacy';
import { getBackendDevicesInfo } from 'llama.rn';
import type { HardwareInfo } from '../types';

/**
 * Cihazın erişilebilir donanım bilgilerini toplar.
 * NOT: Anlık "boş RAM" değerini JavaScript'ten okumanın güvenilir bir yolu yok.
 * Bu yüzden toplam RAM'den işletim sistemi payı düşülerek tahmin yapılır ve
 * son söz, cihaz üzerindeki gerçek model yükleme sonucunda verilir.
 */
export async function analyzeHardware(): Promise<HardwareInfo> {
  const total = Device.totalMemory ?? 0;
  const osShare = Platform.OS === 'ios' ? 0.55 : 0.5; // Uygulamanın pratikte kullanabileceği pay
  const [free, totalDisk] = await Promise.all([
    FS.getFreeDiskStorageAsync().catch(() => 0),
    FS.getTotalDiskCapacityAsync().catch(() => 0),
  ]);

  const accelerators: string[] = [];
  let hasGpuBackend = false;
  try {
    const devices = await getBackendDevicesInfo();
    for (const d of devices) {
      const label = `${d.backend}${d.deviceName ? ` (${d.deviceName})` : ''}`;
      if (!accelerators.includes(label)) accelerators.push(label);
      if (/gpu|igpu/i.test(d.type)) hasGpuBackend = true;
    }
  } catch {
    // Hızlandırıcı bilgisi alınamazsa CPU ile devam edilir.
  }
  if (accelerators.length === 0) accelerators.push('CPU');

  return {
    deviceName: Device.modelName ?? 'Bilinmeyen cihaz',
    os: Device.osName ?? Platform.OS,
    osVersion: Device.osVersion ?? String(Platform.Version),
    cpuArch: Device.supportedCpuArchitectures ?? [],
    totalRamBytes: total,
    usableRamBytes: Math.round(total * osShare),
    totalDiskBytes: totalDisk,
    freeDiskBytes: free,
    accelerators,
    hasGpuBackend,
    isEmulator: !Device.isDevice,
  };
}
