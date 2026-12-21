// When the clock screen switches between its day and night colors.
export const clockThemeConfig = {
  mode: 'sun', // 'sun' follows sunrise and sunset, 'fixed' uses the times below
  // Local time, 24 hour. In 'sun' mode these are the backup if sun times are missing.
  dayStart: '06:00',
  nightStart: '18:00',
}
