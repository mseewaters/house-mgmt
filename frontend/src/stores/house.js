// src/stores/house.js
// Simple Pinia store for house management data

import { defineStore } from 'pinia'
import { apiService } from '../services/api.js'
import { timingService } from '../services/timingService.js'

// Task lists requested before or during a save can be out of date when they arrive
let savesInProgress = 0
let saveCount = 0
const savingTaskIds = new Set()

// Smart initials system - only use two letters when there's a conflict
function getSmartInitials(allMembers) {
  const initialsMap = new Map()
  
  // First pass: assign single letter initials
  allMembers.forEach(member => {
    if (!member.name) return
    const firstLetter = member.name[0].toUpperCase()
    
    if (!initialsMap.has(firstLetter)) {
      initialsMap.set(firstLetter, [])
    }
    initialsMap.get(firstLetter).push(member)
  })
  
  // Second pass: resolve conflicts with two letters
  const finalInitials = new Map()
  
  initialsMap.forEach((members, firstLetter) => {
    if (members.length === 1) {
      // No conflict - use single letter
      finalInitials.set(members[0].member_id, firstLetter)
    } else {
      // Conflict - use two letters for conflicting names
      members.forEach(member => {
        const twoLetter = member.name.substring(0, 2).toUpperCase()
        finalInitials.set(member.member_id, twoLetter)
      })
    }
  })
  
  return finalInitials
}

// Get today's date in local timezone (YYYY-MM-DD format)
function getLocalDateString(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export const useHouseStore = defineStore('house', {
  state: () => ({
    // Loading states
    loading: {
      family: false,
      tasks: false,
      weather: false
    },
    
    // Error states
    errors: {
      family: null,
      tasks: null,
      weather: null
    },
    
    // Data
    familyMembers: [],
    dailyTasks: [],
    recurringTasks: [],
    weather: null,
    
    // UI state
    activeTab: 'focus',
    currentDate: new Date().toISOString().split('T')[0], // YYYY-MM-DD
    
    // Time
    currentTime: '',
    currentDayName: '',
    currentDay: '',
    currentMonth: ''
  }),

  getters: {

    // Family members with smart initials applied
    familyMembersWithInitials: (state) => {
      const smartInitials = getSmartInitials(state.familyMembers)
      
      return state.familyMembers.map(member => ({
        ...member,
        member_avatar: smartInitials.get(member.member_id) || '?'
      }))
    },

    // Enhanced focus items with smart initials
    focusItems: (state) => {
      const smartInitials = getSmartInitials(state.familyMembers)
      
      return state.dailyTasks
        .filter(task => task.status !== 'Completed')
        .map(task => {
          const member = state.familyMembers.find(m => m.member_id === task.assigned_to)
          return {
            ...task,
            member_name: member?.name || 'Unknown',
            member_avatar: smartInitials.get(task.assigned_to) || '?',
            is_overdue: timingService.isTaskOverdue(task),
            is_due_now: timingService.isTaskDueNow(task),
            priority: timingService.getTaskPriority(task),
            display_time: timingService.formatDisplayTime(task.due_time || task.due),
            overdue_message: timingService.isTaskOverdue(task) ? timingService.getOverdueMessage(task) : null
          }
        })
        .sort((a, b) => b.priority - a.priority) // Sort by priority (overdue first)
    },

    // Current period tasks (due now, not overdue)
    currentPeriodTasks: (state) => {
      const smartInitials = getSmartInitials(state.familyMembers)
      
      return state.dailyTasks
        .filter(task => task.status !== 'Completed')
        .map(task => {
          const member = state.familyMembers.find(m => m.member_id === task.assigned_to)
          return {
            ...task,
            member_name: member?.name || 'Unknown',
            member_avatar: smartInitials.get(task.assigned_to) || '?',
            is_overdue: timingService.isTaskOverdue(task),
            is_due_now: timingService.isTaskDueNow(task),
            display_time: timingService.formatDisplayTime(task.due_time || task.due)
          }
        })
        .filter(task => !task.is_overdue && task.is_due_now)
        .sort((a, b) => {
          // Sort by member name, then by task name
          if (a.member_name !== b.member_name) {
            return a.member_name.localeCompare(b.member_name)
          }
          return a.task_name.localeCompare(b.task_name)
        })
    },

    // Upcoming tasks (not overdue, not due now, with smart initials)
    upcomingTasks: (state) => {
      const smartInitials = getSmartInitials(state.familyMembers)
      
      return state.dailyTasks
        .filter(task => task.status !== 'Completed')
        .map(task => {
          const member = state.familyMembers.find(m => m.member_id === task.assigned_to)
          return {
            ...task,
            member_name: member?.name || 'Unknown',
            member_avatar: smartInitials.get(task.assigned_to) || '?',
            is_overdue: timingService.isTaskOverdue(task),
            is_due_now: timingService.isTaskDueNow(task),
            is_for_next_period: timingService.isTaskForNextPeriod(task),
            display_time: timingService.formatDisplayTime(task.due_time || task.due)
          }
        })
        .filter(task => !task.is_overdue && !task.is_due_now && task.is_for_next_period)
        .slice(0, 10) // Show max 10 upcoming
        .sort((a, b) => {
            // Sort by member name, then by task name
            if (a.member_name !== b.member_name) {
              return a.member_name.localeCompare(b.member_name)
            }
            return a.task_name.localeCompare(b.task_name)
          }) 
    },

    // Completed tasks for today
    completedTasks: (state) => {
      const smartInitials = getSmartInitials(state.familyMembers)
      
      return state.dailyTasks
        .filter(task => task.status === 'Completed')
        .map(task => {
          const member = state.familyMembers.find(m => m.member_id === task.assigned_to)
          return {
            ...task,
            member_name: member?.name || 'Unknown',
            member_avatar: smartInitials.get(task.assigned_to) || '?',
            completed_display_time: task.completed_at ? 
              new Date(task.completed_at).toLocaleTimeString([], {hour: 'numeric', minute:'2-digit'}) : 
              'Unknown time'
          }
        })
        .sort((a, b) => {
          // Sort by completion time, most recent first
          if (!a.completed_at) return 1
          if (!b.completed_at) return -1
          return new Date(b.completed_at) - new Date(a.completed_at)
        })
    },

    // Get current period name for display
    currentPeriodName: () => {
      const hour = new Date().getHours()
      if (hour < 12) return 'This Morning'
      if (hour < 18) return 'This Afternoon' 
      if (hour < 24) return 'This Evening'
      return 'Tonight'
    },

    // Get next period name
    nextPeriodName: () => {
      const hour = new Date().getHours()
      if (hour < 12) return 'This Afternoon'
      if (hour < 18) return 'This Evening'
      if (hour < 24) return 'Tonight'
      return 'Tomorrow Morning'
    },

    // Enhanced tasks by member with timing info
    tasksByMember: (state) => {
      const memberMap = {}
      
      // Initialize all family members
      state.familyMembers.forEach(member => {
        memberMap[member.member_id] = {
          ...member,
          tasks: [],
          progress: { completed: 0, total: 0, percentage: 0, overdue: 0 }
        }
      })
    
      // Add tasks to members with timing info
      state.dailyTasks.forEach(task => {
        if (memberMap[task.assigned_to]) {
          const enhancedTask = {
            ...task,
            is_overdue: timingService.isTaskOverdue(task),
            is_due_now: timingService.isTaskDueNow(task),
            display_time: timingService.formatDisplayTime(task.due_time || task.due)
          }
          memberMap[task.assigned_to].tasks.push(enhancedTask)
        }
      })
      
      // Calculate enhanced progress
      Object.values(memberMap).forEach(member => {
        const completed = member.tasks.filter(t => t.status === 'Completed').length
        const overdue = member.tasks.filter(t => t.is_overdue && t.status !== 'Completed').length
        const total = member.tasks.length
        member.progress = {
          completed,
          total,
          overdue,
          percentage: total > 0 ? Math.round((completed / total) * 100) : 0
        }
      })
      
      return memberMap
    },

    // Tasks grouped by person with proper sorting for person-oriented UI
    tasksByPersonGrouped: (state) => {
      const smartInitials = getSmartInitials(state.familyMembers)
      
      // Separate people and pets
      const people = state.familyMembers.filter(m => m.member_type === 'Person')
      const pets = state.familyMembers.filter(m => m.member_type === 'Pet')
      
      // Period order for sorting
      const periodOrder = { 'Anytime': 0, 'Morning': 1, 'Afternoon': 2, 'Evening': 3 }
      
      // Helper function to process member's tasks
      const processMemberTasks = (member) => {
        // Get all tasks for this member
        const memberTasks = state.dailyTasks
          .filter(task => task.assigned_to === member.member_id)
          .map(task => ({
            ...task,
            member_name: member.name,
            member_avatar: smartInitials.get(member.member_id) || '?',
            is_overdue: timingService.isTaskOverdue(task),
            is_completed: task.status === 'Completed',
            display_time: timingService.formatDisplayTime(task.due_time || task.due),
            overdue_message: timingService.isTaskOverdue(task) ? timingService.getOverdueMessage(task) : null,
            // Get period for sorting (Morning, Afternoon, Evening)
            period: task.due_time || task.due || 'Evening',
            period_order: periodOrder[task.due_time || task.due] ?? 99
          }))
          // Sort: overdue first, then by period (Morning → Afternoon → Evening)
          .sort((a, b) => {
            // Overdue tasks always first
            if (a.is_overdue && !b.is_overdue) return -1
            if (!a.is_overdue && b.is_overdue) return 1
            
            // Within same overdue status, sort by period
            return a.period_order - b.period_order
          })
        
        // Calculate progress
        const completed = memberTasks.filter(t => t.is_completed).length
        const total = memberTasks.length
        
        return {
          member_id: member.member_id,
          name: member.name,
          member_type: member.member_type,
          avatar: smartInitials.get(member.member_id) || '?',
          tasks: memberTasks,
          progress: {
            completed,
            total,
            percentage: total > 0 ? Math.round((completed / total) * 100) : 0
          }
        }
      }
      
      // Process people (expect 2: Marjorie, Bob)
      const peopleWithTasks = people.map(processMemberTasks)
      
      // Process pets (expect 3: Layla, Lucy, Sadie)
      const petsWithTasks = pets.map(processMemberTasks)
      
      return {
        people: peopleWithTasks,
        pets: petsWithTasks
      }
    },

  // Separate people and pets
  people: (state) => state.familyMembers.filter(m => m.member_type === 'Person'),
  pets: (state) => state.familyMembers.filter(m => m.member_type === 'Pet')
  },

  actions: {
    // Initialize all data
    async initializeData() {
      console.log('🏠 Initializing house data...')
      await Promise.all([
        this.loadFamilyMembers(),
        this.loadDailyTasks(), // Will now use explicit today's date
        this.loadWeather()
      ])
      this.updateDateTime()
    },

    // Load family members
    async loadFamilyMembers() {
      this.loading.family = true
      this.errors.family = null
      
      try {
        this.familyMembers = await apiService.getFamilyMembers()
        console.log(`✅ Loaded ${this.familyMembers.length} family members`)
      } catch (error) {
        this.errors.family = error.message
        console.error('❌ Failed to load family members:', error)
      } finally {
        this.loading.family = false
      }
    },

    // Load daily tasks
    async loadDailyTasks(date = null) {
      this.loading.tasks = true
      this.errors.tasks = null
      
      try {
        // Always use explicit date - either provided date or today
        const targetDate = date || getLocalDateString() // Local date in YYYY-MM-DD
        
        console.log(`🗓️ Loading daily tasks for explicit date: ${targetDate}`)
        const savesBefore = saveCount
        const tasks = await apiService.getDailyTasks(targetDate)
        if (savesInProgress || savesBefore !== saveCount) return // the save reloads the list itself
        this.dailyTasks = tasks
        
        console.log(`✅ Loaded ${this.dailyTasks.length} daily tasks for ${targetDate}`)
      } catch (error) {
        this.errors.tasks = error.message
        console.error('❌ Failed to load daily tasks:', error)
      } finally {
        this.loading.tasks = false
      }
    },


    // Load weather
    async loadWeather() {
      this.loading.weather = true
      this.errors.weather = null
      
      try {
        this.weather = await apiService.getWeather()
        console.log('✅ Weather loaded:', this.weather.current.temperature + '°F')
      } catch (error) {
        this.errors.weather = error.message
        console.error('❌ Failed to load weather:', error)
      } finally {
        this.loading.weather = false
      }
    },

    /**
     * Mark a task done, or undo it. The screen changes right away, and changes back if
     * saving fails. A second tap on the same task is ignored until the first is saved.
     */
    async toggleTask(taskId) {
      const task = this.dailyTasks.find((t) => t.task_id === taskId)
      if (!task || savingTaskIds.has(taskId)) return
      
      const { status, completed_at } = task
      const isDone = status === 'Completed'
      Object.assign(task, isDone
        ? { status: 'Pending', completed_at: null }
        : { status: 'Completed', completed_at: new Date().toISOString() })
      
      savingTaskIds.add(taskId)
      savesInProgress++
      try {
        await (isDone ? apiService.undoTaskCompletion(taskId) : apiService.completeTask(taskId))
      } catch (error) {
        Object.assign(task, { status, completed_at })
        throw error
      } finally {
        savingTaskIds.delete(taskId)
        savesInProgress--
        saveCount++
        // Not awaited, so a failed save is reported right away
        if (!savesInProgress) this.loadDailyTasks()
      }
    },

    // Complete a task
    async completeTask(taskId) {
      try {
        console.log('🔄 Completing task ID:', taskId)
        
        const result = await apiService.completeTask(taskId)
        console.log('✅ Task completed successfully:', result)
        
        // Reload all daily tasks to get fresh state
        await this.loadDailyTasks()
        console.log('🔄 Tasks reloaded after completion')
        
        return result
      } catch (error) {
        console.error('❌ Failed to complete task:', error)
        throw error
      }
    },

    // Undo task completion - now uses real backend API
    async undoTaskCompletion(taskId) {
      try {
        console.log('🔄 Undoing task completion via backend:', taskId)
        
        const result = await apiService.undoTaskCompletion(taskId)
        console.log('✅ Task completion undone successfully:', result)
        
        // Reload all daily tasks to get fresh state from backend
        await this.loadDailyTasks()
        console.log('🔄 Tasks reloaded after undo')
        
        return result
      } catch (error) {
        console.error('❌ Failed to undo task completion:', error)
        throw error
      }
    },

    // Update current time
    updateDateTime() {
      const now = new Date()
      this.currentTime = now.toLocaleTimeString([], {hour: 'numeric', minute:'2-digit'})
      this.currentDayName = now.toLocaleDateString([], {weekday: 'long'})
      this.currentDay = now.getDate().toString()
      this.currentMonth = now.toLocaleDateString([], {month: 'long'})
    },

    // Set active tab
    setActiveTab(tab) {
      this.activeTab = tab
      console.log('📱 Active tab:', tab)
    },

    // Change date for daily tasks
    async changeDate(newDate) {
      this.currentDate = newDate
      await this.loadDailyTasks(newDate)
    },

    // Family Member CRUD
    async createFamilyMember(memberData) {
      try {
        const newMember = await apiService.createFamilyMember(memberData)
        this.familyMembers.push(newMember)
        console.log('✅ Family member created:', newMember.name)
        return newMember
      } catch (error) {
        console.error('❌ Failed to create family member:', error)
        throw error
      }
    },

    async updateFamilyMember(memberId, memberData) {
      try {
        const updatedMember = await apiService.updateFamilyMember(memberId, memberData)
        const index = this.familyMembers.findIndex(m => m.member_id === memberId)
        if (index !== -1) {
          this.familyMembers[index] = updatedMember
        }
        console.log('✅ Family member updated:', updatedMember.name)
        return updatedMember
      } catch (error) {
        console.error('❌ Failed to update family member:', error)
        throw error
      }
    },

    async deleteFamilyMember(memberId) {
      try {
        await apiService.deleteFamilyMember(memberId)
        const index = this.familyMembers.findIndex(m => m.member_id === memberId)
        if (index !== -1) {
          const deletedMember = this.familyMembers.splice(index, 1)[0]
          console.log('✅ Family member deleted:', deletedMember.name)
        }
      } catch (error) {
        console.error('❌ Failed to delete family member:', error)
        throw error
      }
    },

    // Recurring Task CRUD
    async loadRecurringTasks() {
      this.loading.tasks = true
      this.errors.tasks = null
      
      try {
        this.recurringTasks = await apiService.getRecurringTasks()
        console.log(`✅ Loaded ${this.recurringTasks.length} recurring tasks`)
      } catch (error) {
        this.errors.tasks = error.message
        console.error('❌ Failed to load recurring tasks:', error)
      } finally {
        this.loading.tasks = false
      }
    },

    async createRecurringTask(taskData) {
      try {
        const newTask = await apiService.createRecurringTask(taskData)
        this.recurringTasks.push(newTask)
        await this.loadDailyTasks() // it may be due today
        console.log('✅ Recurring task created:', newTask.task_name)
        return newTask
      } catch (error) {
        console.error('❌ Failed to create recurring task:', error)
        throw error
      }
    },

    async updateRecurringTask(taskId, taskData) {
      try {
        const updatedTask = await apiService.updateRecurringTask(taskId, taskData)
        const index = this.recurringTasks.findIndex(t => t.task_id === taskId)
        if (index !== -1) {
          this.recurringTasks[index] = updatedTask
        }
        await this.loadDailyTasks()
        console.log('✅ Recurring task updated:', updatedTask.task_name)
        return updatedTask
      } catch (error) {
        console.error('❌ Failed to update recurring task:', error)
        throw error
      }
    },

    async deleteRecurringTask(taskId) {
      try {
        await apiService.deleteRecurringTask(taskId)
        const index = this.recurringTasks.findIndex(t => t.task_id === taskId)
        if (index !== -1) {
          const deletedTask = this.recurringTasks.splice(index, 1)[0]
          console.log('✅ Recurring task deleted:', deletedTask.task_name)
        }
        await this.loadDailyTasks()
      } catch (error) {
        console.error('❌ Failed to delete recurring task:', error)
        throw error
      }
    },

  }
})