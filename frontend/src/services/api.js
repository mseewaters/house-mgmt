// src/services/api.js
// Simple JavaScript API service - no TypeScript complexity

import axios from 'axios'

// API Configuration
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'https://klfhoqakm5.execute-api.us-east-1.amazonaws.com/Stage'

// Create axios instance
const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
  },
})

// Simple request logging
api.interceptors.request.use(config => {
  console.log(`🚀 API Request: ${config.method?.toUpperCase()} ${config.url}`)
  return config
})

api.interceptors.response.use(
  response => {
    console.log(`✅ API Response: ${response.status} ${response.config.url}`)
    return response
  },
  error => {
    console.error(`❌ API Error: ${error.response?.status || error.code} ${error.config?.url}`)
    return Promise.reject(error)
  }
)

// Export all API functions as a service object
export const apiService = {
  // Family Members - Using correct endpoints from your backend
  async getFamilyMembers() {
    const response = await api.get('/api/family-members')
    return response.data
  },

  async createFamilyMember(memberData) {
    const response = await api.post('/api/family-members', memberData)
    return response.data
  },

  async updateFamilyMember(memberId, memberData) {
    const response = await api.put(`/api/family-members/${memberId}`, memberData)
    return response.data
  },

  async deleteFamilyMember(memberId) {
    await api.delete(`/api/family-members/${memberId}`)
    return true
  },

  // Recurring Tasks
  async getRecurringTasks() {
    const response = await api.get('/api/recurring-tasks')
    return response.data
  },

  async deleteRecurringTask(taskId) {
    await api.delete(`/api/recurring-tasks/${taskId}`)
    return true
  },

  // One or more tasks from the Add task form
  async createTasks(form) {
    const response = await api.post('/api/tasks', form)
    return response.data
  },

  async updateTask(taskId, form) {
    const response = await api.put(`/api/tasks/${taskId}`, form)
    return response.data
  },

  // Daily Tasks
  async getDailyTasks(date = null) {
    const params = date ? { date } : {}
    const response = await api.get('/api/daily-tasks', { params })
    return response.data
  },

  async completeTask(taskId) {
    const response = await api.put(`/api/daily-tasks/${taskId}/complete`)
    return response.data
  },

  async undoTaskCompletion(taskId) {
    try {
      const response = await api.put(`/api/daily-tasks/${taskId}/uncomplete`)
      console.log('✅ Task uncompleted via backend API')
      return response.data
    } catch (error) {
      console.error('❌ API Error - Undo task completion:', error)
      throw error
    }
  },

  // Weather
  async getWeather() {
    const response = await api.get('/api/weather')
    return response.data
  },

  // Meals
  async getMeals(params = {}) {
    const response = await api.get('/api/meals', { params })
    return response.data
  },

  async updateMealStatus(mealId, statusUpdate) {
    const response = await api.put(`/api/meals/${mealId}/status`, statusUpdate)
    return response.data
  }
}

export default apiService