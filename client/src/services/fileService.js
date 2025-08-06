import axios from 'axios';

// Use the base URL from environment variable or default to relative path
const BASE_URL = import.meta.env.VITE_API_URL || '';
const API_URL = `${BASE_URL}/api/files`;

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

export const uploadFile = async (file) => {
  try {
    const formData = new FormData();
    formData.append('file', file);
    const response = await api.post(`${API_URL}/upload`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return response.data;
  } catch (error) {
    throw error.response?.data || error.message;
  }
};

export const getAllFiles = async () => {
  try {
    const response = await api.get(`${API_URL}/all`);
    // Handle both array and { files: [...] }
    if (Array.isArray(response.data)) return response.data;
    if (response.data && Array.isArray(response.data.files)) return response.data.files;
    return [];
  } catch (error) {
    throw error.response?.data || error.message;
  }
};

export const deleteFile = async (fileId) => {
  try {
    const response = await api.delete(`${API_URL}/${fileId}`);
    return response.data;
  } catch (error) {
    throw error.response?.data || error.message;
  }
};

export const downloadFile = async (fileId) => {
  try {
    const response = await api.get(`${API_URL}/${fileId}/download`, {
      responseType: 'blob',
    });
    return response.data;
  } catch (error) {
    throw error.response?.data || error.message;
  }
};

export const forgotPasswordRequest = async (email) => {
  return api.post('/auth/forgot-password', { email });
};

export const verifyResetOTP = async (email, otp) => {
  return api.post('/auth/verify-reset-otp', { email, otp });
};

export const resetPassword = async (email, otp, newPassword, confirmPassword) => {
  return api.post('/auth/reset-password', { email, otp, newPassword, confirmPassword });
};

const fileService = {
  uploadFile,
  getAllFiles,
  deleteFile,
  downloadFile,
  // Analyze a file with Gemini
  analyzeFile: async (fileId, question) => {
    try {
      const response = await api.post(`${API_URL}/analyze/${fileId}`, { 
        question: question || 'Analyze this file' 
      });
      return response.data;
    } catch (error) {
      console.error('File analysis error:', error);
      throw error; // Throw the original error to handle it in the component
    }
  },
};

fileService.forgotPasswordRequest = forgotPasswordRequest;
fileService.verifyResetOTP = verifyResetOTP;
fileService.resetPassword = resetPassword;

export default fileService; 