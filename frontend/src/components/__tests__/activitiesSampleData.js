// Fixed sample data matching docs/house-app-handoff/mockups/activities-busy-day.png.
// Used by tests.
const task = (id, period, status = 'open', note = '') => ({ id, title: id.split('/')[1], period, status, note })

export const activitiesSampleData = {
  panel: {
    timeText: '5:20 PM',
    dayName: 'Monday',
    dateText: '21 December',
    weather: { icon: 'rain', temp: 47, condition: 'Light rain', high: 53, low: 34, humidity: 46, wind: 14 },
    forecast: [
      { day: 'Tue', icon: 'cloud', high: 46, low: 24 },
      { day: 'Wed', icon: 'rain', high: 61, low: 33 },
      { day: 'Thu', icon: 'rain', high: 64, low: 49 },
      { day: 'Fri', icon: 'rain', high: 42, low: 32 },
      { day: 'Sat', icon: 'partly-day', high: 46, low: 30 },
    ],
    updatedText: 'Updated 5:17 PM',
  },
  members: [
    { id: 'bob', name: 'Bob', icon: 'man', color: 'bob' },
    { id: 'marjorie', name: 'Marjorie', icon: 'woman', color: 'marjorie' },
    { id: 'layla', name: 'Layla', icon: 'dog', color: 'layla' },
    { id: 'lucy', name: 'Lucy', icon: 'dog', color: 'lucy' },
    { id: 'sadie', name: 'Sadie', icon: 'cat', color: 'sadie' },
  ],
  tasksByMember: {
    bob: [
      task('b/Evening pills', 'evening'), task('b/Trash to curb', 'evening'), task('b/Load dishwasher', 'evening'),
      task('b/Lock up', 'evening'), task('b/Morning pills', 'morning', 'done'),
    ],
    marjorie: [
      task('m/Vitamins', 'morning', 'overdue'), task('m/Plan meals', 'evening'), task('m/Prep coffee', 'evening'),
      task('m/Morning pill', 'morning', 'done'), task('m/Pill setup', 'anytime', 'done'),
    ],
    layla: [
      task('la/Flea treatment', 'anytime', 'overdue', '3 days late'), task('la/Dinner', 'afternoon', 'overdue'),
      task('la/Before bed treats', 'evening'), task('la/Breakfast', 'morning', 'done'),
    ],
    lucy: [
      task('lu/Bath', 'anytime'), task('lu/Dinner', 'evening'), task('lu/Before bed treats', 'evening'),
      task('lu/Breakfast', 'morning', 'done'),
    ],
    sadie: [
      task('s/Slurp', 'evening'), task('s/Visit Sadie', 'evening'), task('s/Clean litter', 'evening'),
      task('s/Breakfast', 'morning', 'done'),
    ],
  },
  houseTasks: [task('h/Change furnace filter', 'anytime'), task('h/Buy light bulbs', 'anytime'), task('h/Return library books', 'anytime')],
}
