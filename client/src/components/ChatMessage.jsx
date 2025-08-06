import React from 'react';
import {
  Box,
  Text,
  VStack,
  HStack,
  Icon,
  Link,
  useColorModeValue,
  Image,
  Badge,
} from '@chakra-ui/react';
import { FaFile, FaImage, FaDownload } from 'react-icons/fa';

const ChatMessage = ({ message }) => {
  const isUser = message.role === 'user';
  const bgColor = useColorModeValue(
    isUser ? 'blue.50' : 'gray.50',
    isUser ? 'blue.900' : 'gray.700'
  );
  const textColor = useColorModeValue('gray.800', 'gray.100');
  const borderColor = useColorModeValue('gray.200', 'gray.600');
  const fileBg = useColorModeValue('white', 'gray.800');
  const fileBorder = useColorModeValue('gray.200', 'gray.600');

  const getFileIcon = (fileType) => {
    if (!fileType) return FaFile;
    return fileType.startsWith('image/') ? FaImage : FaFile;
  };

  const formatFileSize = (bytes) => {
    if (!bytes) return '0 B';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  const renderFile = (file) => {
    if (!file) return null;

    const isImage = file.fileType?.startsWith('image/');

    return (
      <Box
        mt={2}
        p={3}
        bg={fileBg}
        borderRadius="md"
        borderWidth={1}
        borderColor={fileBorder}
        maxW="400px"
      >
        <HStack spacing={3}>
          <Icon
            as={getFileIcon(file.fileType)}
            boxSize={5}
            color={useColorModeValue('blue.500', 'blue.300')}
          />
          <VStack align="start" spacing={1} flex={1}>
            <Text fontSize="sm" fontWeight="medium" color={textColor}>
              {file.fileName}
            </Text>
            <HStack spacing={2}>
              <Badge colorScheme="blue" fontSize="xs">
                {formatFileSize(file.fileSize)}
              </Badge>
              {isImage && (
                <Badge colorScheme="green" fontSize="xs">
                  Image
                </Badge>
              )}
            </HStack>
          </VStack>
          <Link href={file.fileUrl} download={file.fileName} isExternal>
            <Icon
              as={FaDownload}
              boxSize={4}
              color={useColorModeValue('blue.500', 'blue.300')}
              _hover={{ color: useColorModeValue('blue.600', 'blue.200') }}
            />
          </Link>
        </HStack>
        {isImage && (
          <Box mt={2}>
            <Image
              src={file.fileUrl}
              alt={file.fileName}
              maxH="200px"
              objectFit="contain"
              borderRadius="md"
            />
          </Box>
        )}
      </Box>
    );
  };

  return (
    <Box
      alignSelf={isUser ? 'flex-end' : 'flex-start'}
      maxW="80%"
      bg={bgColor}
      p={4}
      borderRadius="lg"
      borderWidth={1}
      borderColor={borderColor}
    >
      <VStack align="start" spacing={2}>
        <Text color={textColor} whiteSpace="pre-wrap">
          {message.content}
        </Text>
        {message.file && renderFile(message.file)}
      </VStack>
    </Box>
  );
};

export default ChatMessage; 