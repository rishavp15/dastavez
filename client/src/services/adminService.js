import axios from 'axios';

// Use the base URL from environment variable or default to relative path
const BASE_URL = import.meta.env.VITE_API_URL || '';
const API_URL = `${BASE_URL}/api/admin`;

// Create axios instance with default config
const api = axios.create({
  baseURL: BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add request interceptor to add token to all requests
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

export const getAllUsers = async () => {
  try {
    const response = await api.get(`${API_URL}/users`);
    return response.data;
  } catch (error) {
    throw error.response?.data || error.message;
  }
};

export const removeUser = async (userId) => {
  try {
    const response = await api.delete(`${API_URL}/users/${userId}`);
    return response.data;
  } catch (error) {
    throw error.response?.data || error.message;
  }
};

export const getFinancialStats = async () => {
  try {
    const response = await api.get(`${API_URL}/stats`);
    return response.data;
  } catch (error) {
    throw error.response?.data || error.message;
  }
};

export const updateSubscriptionPricing = async (newPrice) => {
  try {
    const response = await api.put(`${API_URL}/subscription/price`, { price: newPrice });
    return response.data;
  } catch (error) {
    throw error.response?.data || error.message;
  }
};
