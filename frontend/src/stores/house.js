// src/stores/house.js
// Simple Pinia store for house management data

import { defineStore } from 'pinia'
import { apiService } from '../services/api.js'
import { toDateString } from '../services/dates.js'

// Task lists requested before or during a save can be out of date when they arrive
let savesInProgress = 0
let saveCount = 0
const savingTaskIds = new Set()

export const useHouseStore = defineStore('house', {
  state: () => ({
    // Loading states
    loading: {
      family: false,
      tasks: false,
      recurring: false,
      weather: false
    },
    
    // Error states
    errors: {
      family: null,
      tasks: null,
      recurring: null,
      weather: null
    },
    
    // Data
    familyMembers: [],
    dailyTasks: [],
    recurringTasks: [],
    weather: null,

    // UI state
    activeTab: 'activities'
  }),

  actions: {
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
        const targetDate = date || toDateString() // Local date in YYYY-MM-DD
        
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

    // Set active tab
    setActiveTab(tab) {
      this.activeTab = tab
      console.log('📱 Active tab:', tab)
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
      this.loading.recurring = true
      this.errors.recurring = null
      
      try {
        this.recurringTasks = await apiService.getRecurringTasks()
        console.log(`✅ Loaded ${this.recurringTasks.length} recurring tasks`)
      } catch (error) {
        this.errors.recurring = error.message
        console.error('❌ Failed to load recurring tasks:', error)
      } finally {
        this.loading.recurring = false
      }
    },

    // From the Add task form: a separate task for each person
    async createTasks(form) {
      this.recurringTasks.push(...(await apiService.createTasks(form)))
      await this.loadDailyTasks() // it may be due today
    },

    async updateTask(taskId, form) {
      const updated = await apiService.updateTask(taskId, form)
      const index = this.recurringTasks.findIndex(t => t.task_id === taskId)
      if (index !== -1) this.recurringTasks[index] = updated
      await this.loadDailyTasks()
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