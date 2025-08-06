import { useState, useEffect, useRef } from 'react';
import {
  Box,
  Container,
  VStack,
  Input,
  IconButton,
  Flex,
  useToast,
  useColorMode,
  useColorModeValue,
  Text,
  HStack,
  Center,
  Button,
  Avatar,
  Heading,
  Badge,
  Tooltip,
  Spinner,
  Icon,
} from '@chakra-ui/react';
import { SunIcon, MoonIcon, DeleteIcon, AttachmentIcon } from '@chakra-ui/icons';
import { RiSendPlaneFill } from 'react-icons/ri';
import axios from 'axios';
import ChatMessage from '../components/ChatMessage';
import { useAuth } from '../context/AuthContext';
import { Link } from 'react-router-dom';
import fileService from '../services/fileService';
import { FaFile, FaTimes, FaPaperclip } from 'react-icons/fa';

const ChatPage = () => {
  const { colorMode, toggleColorMode } = useColorMode();
  const { token, logout, user } = useAuth();
  const toast = useToast();
  
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [remainingMessages, setRemainingMessages] = useState(null);
  const [subscriptionStatus, setSubscriptionStatus] = useState('free');
  const [isUploading, setIsUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [analyzingFile, setAnalyzingFile] = useState(false);
  
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);
  
  const bgColor = useColorModeValue('white', 'gray.800');
  const borderColor = useColorModeValue('gray.200', 'gray.700');
  const inputBg = useColorModeValue('white', 'gray.700');
  const textColor = useColorModeValue('gray.600', 'gray.300');
  const headerBg = useColorModeValue('white', 'gray.800');
  const bgMain = useColorModeValue('gray.50', 'gray.900');
  const placeholderColor = useColorModeValue('gray.500', 'gray.400');

  const BASE_URL = import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/api` : '/api';

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    const loadInitialMessage = async () => {
      try {
        setIsInitialLoad(true);
        const response = await axios.get(`${BASE_URL}/chat/history`, {
          headers: { 
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        });
        
        if (response.data && response.data.length === 0) {
          // Add welcome message if no history
          setMessages([{
            role: 'assistant',
            content: "Hello! I'm your AI legal assistant. How can I help you today?"
          }]);
        } else {
          setMessages(response.data);
        }
      } catch (error) {
        console.error('Error loading chat:', error);
        toast({
          title: 'Error loading chat',
          description: error.response?.data?.message || 'Could not load chat history',
          status: 'error',
          duration: 3000,
          isClosable: true,
        });
        // Add fallback welcome message on error
        setMessages([{
          role: 'assistant',
          content: "Hello! I'm your AI legal assistant. How can I help you today?"
        }]);
      } finally {
        setIsInitialLoad(false);
      }
    };

    if (token) {
      loadInitialMessage();
    }
  }, [token, toast]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage(e);
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!input.trim() && !selectedFile) return;

    const userMessage = input.trim();
    setInput('');
    setMessages(prev => [...prev, { role: 'user', content: userMessage }]);
    setIsLoading(true);

    try {
      let response;

      if (selectedFile && selectedFile._id) {
        setAnalyzingFile(true);
        response = await fileService.analyzeFile(selectedFile._id, userMessage);
        setAnalyzingFile(false);
        setMessages(prev => [
          ...prev,
          { role: 'assistant', content: response.analysis }
        ]);
        setRemainingMessages(response.remainingMessages);
        setSubscriptionStatus(response.subscriptionStatus);
      } else {
        response = await axios.post(`${BASE_URL}/chat/message`, 
          { message: userMessage },
          { 
            headers: { 
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json'
            }
          }
        );
        setMessages(prev => [
          ...prev,
          { role: 'assistant', content: response.data.response }
        ]);
        setRemainingMessages(response.data.remainingMessages);
        setSubscriptionStatus(response.data.subscriptionStatus);
      }
    } catch (error) {
      console.error('Message error:', error);
      if (error.response?.status === 403 && error.response?.data?.message?.includes('No remaining messages')) {
        toast({
          title: 'Message Limit Reached',
          description: 'You have no remaining messages. Please upgrade to premium for unlimited access.',
          status: 'warning',
          duration: 5000,
          isClosable: true,
          position: 'top'
        });
      } else {
        toast({
          title: 'Error',
          description: error.response?.data?.message || 'Failed to send message',
          status: 'error',
          duration: 3000,
          isClosable: true,
        });
      }
      setMessages(prev => prev.slice(0, -1));
    } finally {
      setIsLoading(false);
    }
  };

  const handleClearChat = async () => {
    try {
      await axios.delete(`${BASE_URL}/chat/clear`, {
        headers: { 
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
      // Reset to welcome message after clearing
      setMessages([{
        role: 'assistant',
        content: "Hello! I'm your AI legal assistant. How can I help you today?"
      }]);
      toast({
        title: 'Chat cleared',
        status: 'success',
        duration: 2000,
      });
    } catch (error) {
      toast({
        title: 'Error clearing chat',
        description: error.response?.data?.message || 'Something went wrong',
        status: 'error',
        duration: 3000,
        isClosable: true,
      });
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    // Check file type
    const allowedTypes = ['application/pdf', 'text/plain', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'image/jpeg', 'image/png'];
    if (!allowedTypes.includes(file.type)) {
      toast({
        title: 'Invalid file type',
        description: 'Please upload a PDF, text file, Word document, or image.',
        status: 'error',
        duration: 3000,
        isClosable: true,
      });
      return;
    }

    // Check file size (5MB limit)
    if (file.size > 5 * 1024 * 1024) {
      toast({
        title: 'File too large',
        description: 'Please upload a file smaller than 5MB.',
        status: 'error',
        duration: 3000,
        isClosable: true,
      });
      return;
    }

    try {
      setUploading(true);
      const response = await fileService.uploadFile(file);
      setSelectedFile(response.file);
      // Update remaining messages count and subscription status
      if (response.remainingMessages !== null) {
        setRemainingMessages(response.remainingMessages);
      }
      setSubscriptionStatus(response.subscriptionStatus);
      toast({
        title: 'File uploaded',
        description: 'File has been uploaded successfully.',
        status: 'success',
        duration: 3000,
        isClosable: true,
      });
    } catch (err) {
      console.error('File upload error:', err);
      if (err.response?.status === 403 && err.response?.data?.message?.includes('No remaining messages')) {
        toast({
          title: 'Message Limit Reached',
          description: 'You have no remaining messages. Please upgrade to premium for unlimited access.',
          status: 'warning',
          duration: 5000,
          isClosable: true,
          position: 'top'
        });
      } else {
        toast({
          title: 'Error',
          description: err.response?.data?.message || 'Failed to upload file',
          status: 'error',
          duration: 3000,
          isClosable: true,
        });
      }
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleFileAnalysis = async (fileId) => {
    try {
      setAnalyzingFile(true);
      const response = await fileService.analyzeFile(fileId);
      
      // Add messages to chat
      setMessages(prev => [
        ...prev,
        {
          type: 'user',
          content: `Analyze this file: ${response.fileName}`,
          timestamp: new Date()
        },
        {
          type: 'ai',
          content: response.analysis,
          timestamp: new Date()
        }
      ]);

      // Update remaining messages count
      if (response.remainingMessages !== null) {
        setRemainingMessages(response.remainingMessages);
      }

      // Update subscription status
      setSubscriptionStatus(response.subscriptionStatus);

      setAnalyzingFile(false);
    } catch (error) {
      setAnalyzingFile(false);
      if (error.response?.status === 403 && error.response?.data?.message?.includes('No remaining messages')) {
        toast({
          title: 'Message Limit Reached',
          description: 'You have no remaining messages. Please upgrade to premium for unlimited access.',
          status: 'warning',
          duration: 5000,
          isClosable: true,
          position: 'top'
        });
      } else {
        toast({
          title: 'Error',
          description: error.response?.data?.message || 'Failed to analyze file',
          status: 'error',
          duration: 5000,
          isClosable: true,
          position: 'top'
        });
      }
    }
  };

  return (
    <Box minH="100vh" bg={bgMain}>
      <Flex
        as="header"
        position="fixed"
        w="full"
        px={4}
        height="60px"
        alignItems="center"
        justifyContent="space-between"
        bg={headerBg}
        borderBottom="1px"
        borderColor={borderColor}
        zIndex="sticky"
      >
        <HStack spacing={4}>
          <Heading size="md" color={textColor}>Law AI Chat</Heading>
          {subscriptionStatus === 'premium' ? (
            <Badge colorScheme="green" fontSize="sm">Premium</Badge>
          ) : (
            <Tooltip label="Upgrade to premium for unlimited messages">
              <Badge colorScheme="blue" fontSize="sm">
                {remainingMessages !== null ? `${remainingMessages} messages left today` : 'Free Plan'}
              </Badge>
            </Tooltip>
          )}
        </HStack>
        <HStack spacing={4}>
          <Link to="/profile">
            <Avatar
              size="sm"
              name={user?.firstName}
              src={user?.profileImage}
              cursor="pointer"
              _hover={{ boxShadow: 'outline', border: '2px solid #3182ce' }}
            />
          </Link>
          <IconButton
            icon={colorMode === 'light' ? <MoonIcon /> : <SunIcon />}
            onClick={toggleColorMode}
            variant="ghost"
            aria-label="Toggle color mode"
          />
          <IconButton
            icon={<DeleteIcon />}
            onClick={handleClearChat}
            variant="ghost"
            aria-label="Clear chat"
          />
          <Button
            onClick={logout}
            variant="ghost"
            colorScheme="red"
          >
            Logout
          </Button>
        </HStack>
      </Flex>

      <Container maxW="container.lg" h="calc(100vh - 100px)" pt="80px">
        <VStack h="full" spacing={4}>
          <Box
            flex="1"
            w="full"
            overflowY="auto"
            borderRadius="xl"
            p={4}
            bg={bgColor}
            borderWidth={1}
            borderColor={borderColor}
            boxShadow="xl"
            position="relative"
            css={{
              '&::-webkit-scrollbar': {
                width: '4px',
              },
              '&::-webkit-scrollbar-track': {
                width: '6px',
              },
              '&::-webkit-scrollbar-thumb': {
                background: borderColor,
                borderRadius: '24px',
              },
            }}
          >
            {isInitialLoad ? (
              <Center h="full">
                <Spinner size="lg" color="blue.500" />
              </Center>
            ) : messages.length === 0 ? (
              <Center h="full">
                <Text color={textColor}>No messages yet. Start a conversation!</Text>
              </Center>
            ) : (
              messages.map((msg, index) => (
                <ChatMessage
                  key={index}
                  message={msg}
                  role={msg.role}
                />
              ))
            )}
            <div ref={messagesEndRef} />
          </Box>

          <Box
            position="fixed"
            bottom={0}
            left={0}
            right={0}
            bg={bgColor}
            p={4}
            boxShadow="lg"
            borderTop="1px"
            borderColor={borderColor}
          >
            <VStack spacing={4} maxW="1200px" mx="auto">
              {selectedFile && (
                <HStack
                  bg={useColorModeValue('blue.50', 'blue.900')}
                  p={3}
                  borderRadius="md"
                  w="100%"
                  justify="space-between"
                >
                  <HStack>
                    <Icon as={FaFile} color="blue.500" />
                    <Text color={textColor}>{selectedFile.fileName}</Text>
                  </HStack>
                  <IconButton
                    icon={<FaTimes />}
                    size="sm"
                    variant="ghost"
                    colorScheme="blue"
                    onClick={() => setSelectedFile(null)}
                  />
                </HStack>
              )}
              <HStack w="100%" spacing={4}>
                <Input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Type your message..."
                  size="lg"
                  bg={inputBg}
                  color={textColor}
                  _placeholder={{ color: placeholderColor }}
                  _hover={{ borderColor: 'blue.300' }}
                  _focus={{ borderColor: 'blue.500', boxShadow: 'none' }}
                  onKeyPress={handleKeyPress}
                />
                <Input
                  type="file"
                  accept=".pdf,.txt,.doc,.docx,.jpg,.jpeg,.png"
                  onChange={handleFileUpload}
                  display="none"
                  id="file-upload"
                />
                <label htmlFor="file-upload">
                  <IconButton
                    as="span"
                    icon={<FaPaperclip />}
                    aria-label="Attach file"
                    size="lg"
                    colorScheme="blue"
                    variant="ghost"
                    isLoading={uploading}
                  />
                </label>
                <Button
                  colorScheme="blue"
                  size="lg"
                  onClick={handleSendMessage}
                  isLoading={isLoading || analyzingFile}
                  loadingText={analyzingFile ? "Analyzing..." : "Sending..."}
                >
                  Send
                </Button>
              </HStack>
            </VStack>
          </Box>
        </VStack>
      </Container>
    </Box>
  );
};

export default ChatPage; 