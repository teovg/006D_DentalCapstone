import type { DeviceReminder, SchedulingResult } from "./reminderPlan";
export type { DeviceReminder, SchedulingResult } from "./reminderPlan";
export const ensureNotificationPermission = async () => false;
export const scheduleReminder = async (
  _reminder: DeviceReminder,
  _scope: string,
): Promise<SchedulingResult> => ({
  status: "unsupported",
  notificationIds: [],
  message:
    "Para recibir este aviso, abre DentalTrack en Android y activa las notificaciones.",
});
export const cancelReminder = async (_id: string, _scope: string) => {};
export const restoreReminders = async (
  _reminders: readonly DeviceReminder[],
  _scope: string,
) => {};
export const clearDeviceReminders = async () => {};

export const syncDeviceReminders = async (
  reminder: DeviceReminder,
  _scope: string,
): Promise<SchedulingResult> => ({
  status: "unsupported",
  notificationIds: [],
  message:
    reminder.enabled === false
      ? "Plan guardado como pausado. En la web no se programan alarmas del teléfono."
      : "En la web se guarda el plan; no suena una alarma del teléfono.",
});
