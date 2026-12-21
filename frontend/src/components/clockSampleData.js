// Fixed sample data matching docs/clock-handoff/mockups/day-some-overdue.png.
// Used by tests and the temporary /clock-preview route.
export const sampleClockProps = {
  theme: 'day',
  dayName: 'Monday',
  timeText: '12:06 PM',
  dateText: '21 December',
  members: [
    { id: 'bob', name: 'Bob', kind: 'man', overdueCount: 2 },
    { id: 'marjorie', name: 'Marjorie', kind: 'woman', overdueCount: 0 },
    { id: 'layla', name: 'Layla', kind: 'dog', overdueCount: 1 },
    { id: 'lucy', name: 'Lucy', kind: 'dog', overdueCount: 0 },
    { id: 'sadie', name: 'Sadie', kind: 'cat', overdueCount: 3 },
  ],
  weather: {
    icon: 'rain',
    temp: 47,
    condition: 'Light rain',
    high: 53,
    low: 34,
    humidity: 46,
    wind: 14,
  },
}
