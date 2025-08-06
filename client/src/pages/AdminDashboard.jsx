import React, { useState, useEffect } from 'react';
import { 
  Box, 
  VStack, 
  HStack, 
  Text, 
  Button, 
  Table, 
  Thead, 
  Tbody, 
  Tr, 
  Th, 
  Td, 
  TableContainer,
  Select,
  Heading,
  useToast,
  Badge,
  Spinner,
  Avatar,
  SimpleGrid,
  Icon,
  Flex,
  Divider,
  useColorMode,
  useColorModeValue,
  IconButton,
  Link,
  Menu,
  MenuButton,
  MenuList,
  MenuItem,
  ButtonGroup,
  FormControl,
  FormLabel,
  Input,
  Card,
  CardBody,
  CardHeader,
  Container,
  NumberInput,
  NumberInputField,
  NumberInputStepper,
  NumberIncrementStepper,
  NumberDecrementStepper,
  useDisclosure,
  Modal,
  ModalOverlay,
  ModalContent,
  ModalHeader,
  ModalBody,
  ModalCloseButton,
  ModalFooter,
  Stat,
  StatLabel,
  StatNumber,
  StatHelpText,
} from '@chakra-ui/react';
import { FaUsers, FaCrown, FaRupeeSign, FaMoon, FaSun, FaFile, FaImage, FaDownload, FaTrash, FaSignOutAlt } from 'react-icons/fa';
import { FiDownload, FiTrash2 } from 'react-icons/fi';
import { getAllUsers, removeUser } from '../services/adminService';
import { getAllFiles, deleteFile, downloadFile } from '../services/fileService';
import { useAuth } from '../context/AuthContext';
import { getSubscriptionPrice, updateSubscriptionPrice, createCoupon, getCoupons, editCoupon, deleteCoupon } from '../services/subscriptionService';
import { formatCurrency } from '../utils/format';
import { useNavigate } from 'react-router-dom';

const AdminDashboard = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const { colorMode, toggleColorMode } = useColorMode();
  const [isLoading, setIsLoading] = useState(true);
  const [currentPrice, setCurrentPrice] = useState(0);
  const [users, setUsers] = useState([]);
  const [files, setFiles] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [isCreatingCoupon, setIsCreatingCoupon] = useState(false);
  const [newCoupon, setNewCoupon] = useState({
    code: '',
    discountPercentage: 0,
    maxUses: 1,
    validFrom: new Date().toISOString().split('T')[0],
    validUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  });
  const { isOpen, onOpen, onClose } = useDisclosure();
  const [isEditingCoupon, setIsEditingCoupon] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState(null);
  const [editCouponLoading, setEditCouponLoading] = useState(false);
  const [deleteCouponLoadingId, setDeleteCouponLoadingId] = useState(null);

  // Color mode values
  const bgMain = useColorModeValue('gray.50', 'gray.900');
  const cardBg = useColorModeValue('white', 'gray.800');
  const cardShadow = useColorModeValue('md', 'dark-lg');
  const headingColor = useColorModeValue('blue.700', 'blue.300');
  const sectionTitle = useColorModeValue('gray.700', 'gray.200');
  const textColor = useColorModeValue('gray.600', 'gray.300');
  const tableHeaderBg = useColorModeValue('gray.100', 'gray.700');
  const tableRowHover = useColorModeValue('gray.50', 'gray.700');
  const badgeFreeBg = useColorModeValue('gray.200', 'gray.600');
  const badgeFreeColor = useColorModeValue('gray.700', 'gray.100');
  const badgePremiumBg = useColorModeValue('yellow.300', 'yellow.600');
  const badgePremiumColor = useColorModeValue('yellow.800', 'yellow.100');

  useEffect(() => {
    if (!user?.isAdmin) {
      navigate('/');
      return;
    }
    fetchData();
  }, [user, navigate]);

  const fetchData = async () => {
    try {
      setIsLoading(true);
      const [priceResponse, usersResponse, filesResponse, couponsResponse] = await Promise.all([
        getSubscriptionPrice(),
        getAllUsers(),
        getAllFiles(),
        getCoupons(),
      ]);
      setCurrentPrice(priceResponse?.price || 0);
      setUsers(Array.isArray(usersResponse) ? usersResponse : []);
      setFiles(Array.isArray(filesResponse) ? filesResponse : []);
      setCoupons(couponsResponse?.coupons || []);
    } catch (error) {
        toast({
          title: 'Error',
        description: error.message || 'Failed to fetch data',
          status: 'error',
          duration: 5000,
        isClosable: true,
        });
      } finally {
      setIsLoading(false);
    }
  };

  const handlePriceUpdate = async (e) => {
    e.preventDefault();
    try {
      if (!currentPrice || currentPrice <= 0) {
        toast({
          title: 'Error',
          description: 'Please enter a valid price greater than 0',
          status: 'error',
          duration: 5000,
          isClosable: true,
        });
        return;
      }
      await updateSubscriptionPrice(currentPrice);
      toast({
        title: 'Success',
        description: 'Subscription price updated',
        status: 'success',
        duration: 3000,
        isClosable: true,
      });
      fetchData();
    } catch (error) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to update price',
        status: 'error',
        duration: 5000,
        isClosable: true,
      });
    }
  };

  const handleCreateCoupon = async () => {
    try {
      setIsCreatingCoupon(true);
      await createCoupon(newCoupon);
      toast({
        title: 'Success',
        description: 'Coupon created',
        status: 'success',
        duration: 3000,
        isClosable: true,
      });
      onClose();
      fetchData();
    } catch (error) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to create coupon',
        status: 'error',
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setIsCreatingCoupon(false);
    }
  };

  const handleRemoveUser = async (userId) => {
    try {
      await removeUser(userId);
      setUsers(users.filter((user) => user._id !== userId));
      toast({
        title: 'Success',
        description: 'User removed',
        status: 'success',
        duration: 3000,
        isClosable: true,
      });
    } catch (err) {
      toast({
        title: 'Error',
        description: err.message || 'Failed to remove user',
        status: 'error',
        duration: 3000,
        isClosable: true,
      });
    }
  };

  const handleDeleteFile = async (fileId) => {
    try {
      await deleteFile(fileId);
      setFiles(files.filter((file) => file._id !== fileId));
      toast({
        title: 'Success',
        description: 'File deleted',
        status: 'success',
        duration: 3000,
        isClosable: true,
      });
    } catch (err) {
      toast({
        title: 'Error',
        description: err.message || 'Failed to delete file',
        status: 'error',
        duration: 3000,
        isClosable: true,
      });
    }
  };

  const getFileIcon = (mimeType) => {
    if (!mimeType) return FaFile;
    return mimeType.startsWith('image/') ? FaImage : FaFile;
  };

  const formatFileSize = (bytes) => {
    if (!bytes) return '0 B';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  // Simple stats
  const totalUsers = users.length;
  const premiumUsers = users.filter(u => u.subscriptionStatus === 'premium').length;
  const totalRevenue = premiumUsers * currentPrice;

  const handleEditCoupon = (coupon) => {
    setEditingCoupon({ ...coupon });
    setIsEditingCoupon(true);
  };

  const handleEditCouponSubmit = async (e) => {
    e.preventDefault();
    setEditCouponLoading(true);
    try {
      await editCoupon(editingCoupon._id, editingCoupon);
      toast({
        title: 'Coupon updated',
        status: 'success',
        duration: 3000,
        isClosable: true,
      });
      setIsEditingCoupon(false);
      setEditingCoupon(null);
      fetchData();
    } catch (error) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to update coupon',
        status: 'error',
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setEditCouponLoading(false);
    }
  };

  const handleDeleteCoupon = async (id) => {
    setDeleteCouponLoadingId(id);
    try {
      await deleteCoupon(id);
      toast({
        title: 'Coupon deleted',
        status: 'success',
        duration: 3000,
        isClosable: true,
      });
      fetchData();
    } catch (error) {
      toast({
        title: 'Error',
        description: error.message || 'Failed to delete coupon',
        status: 'error',
        duration: 5000,
        isClosable: true,
      });
    } finally {
      setDeleteCouponLoadingId(null);
    }
  };

  return (
    <Container maxW="container.lg" py={8}>
      <VStack spacing={8} align="stretch">
        <Flex justify="space-between" align="center">
          <Heading>Admin Dashboard</Heading>
          <Button leftIcon={<FaSignOutAlt />} colorScheme="red" variant="outline" onClick={logout}>Logout</Button>
        </Flex>

        {/* Stats */}
        <SimpleGrid columns={{ base: 1, md: 3 }} spacing={6}>
          <Card>
            <CardBody>
              <HStack>
                <Icon as={FaUsers} boxSize={6} color="blue.500" />
                <Box>
                  <Text fontSize="sm">Total Users</Text>
                  <Text fontWeight="bold" fontSize="2xl">{totalUsers}</Text>
            </Box>
              </HStack>
            </CardBody>
          </Card>
          <Card>
            <CardBody>
              <HStack>
                <Icon as={FaCrown} boxSize={6} color="yellow.500" />
                <Box>
                  <Text fontSize="sm">Premium Users</Text>
                  <Text fontWeight="bold" fontSize="2xl">{premiumUsers}</Text>
            </Box>
              </HStack>
            </CardBody>
          </Card>
          <Card>
            <CardBody>
              <HStack>
                <Icon as={FaRupeeSign} boxSize={6} color="green.500" />
                <Box>
                  <Text fontSize="sm">Total Revenue</Text>
                  <Text fontWeight="bold" fontSize="2xl">{formatCurrency(totalRevenue)}</Text>
            </Box>
          </HStack>
            </CardBody>
          </Card>
        </SimpleGrid>

        {/* Subscription Price */}
        <Card>
          <CardHeader>
            <Heading size="md">Subscription Management</Heading>
          </CardHeader>
          <CardBody>
            <form onSubmit={handlePriceUpdate}>
              <HStack>
                <FormControl>
                  <FormLabel>Premium Subscription Price (₹)</FormLabel>
                  <NumberInput value={currentPrice} min={0} precision={2} onChange={val => setCurrentPrice(Number(val))}>
                    <NumberInputField />
                    <NumberInputStepper>
                      <NumberIncrementStepper />
                      <NumberDecrementStepper />
                    </NumberInputStepper>
                  </NumberInput>
                </FormControl>
                <Button type="submit" colorScheme="blue" isLoading={isLoading}>Update Price</Button>
              </HStack>
            </form>
          </CardBody>
        </Card>

        {/* User Management */}
        <Card boxShadow="lg" borderRadius="lg" mt={4}>
          <CardHeader pb={0}>
            <Heading size="md" color={headingColor}>User Management</Heading>
          </CardHeader>
          <CardBody>
            {isLoading ? <Spinner /> : (
          <TableContainer>
                <Table size="sm" variant="striped" colorScheme="gray">
              <Thead>
                <Tr>
                      <Th fontWeight="bold">Name</Th>
                      <Th fontWeight="bold">Email</Th>
                      <Th fontWeight="bold">Subscription</Th>
                      <Th fontWeight="bold">Actions</Th>
                </Tr>
              </Thead>
              <Tbody>
                    {users.length === 0 ? (
                      <Tr><Td colSpan={4} textAlign="center">No users found.</Td></Tr>
                    ) : users.map(user => (
                      <Tr key={user._id} _hover={{ bg: tableRowHover }}>
                    <Td>{user.firstName} {user.lastName}</Td>
                    <Td>{user.email}</Td>
                        <Td>
                          <Badge colorScheme={user.subscriptionStatus === 'premium' ? 'yellow' : 'gray'}>
                            {user.subscriptionStatus === 'premium' ? 'PREMIUM' : 'FREE'}
                          </Badge>
                        </Td>
                        <Td>
                          <Button size="xs" colorScheme="red" onClick={() => handleRemoveUser(user._id)}>Remove</Button>
                        </Td>
                      </Tr>
                    ))}
                  </Tbody>
                </Table>
              </TableContainer>
            )}
          </CardBody>
        </Card>

        {/* File Management */}
        <Card boxShadow="lg" borderRadius="lg" mt={4}>
          <CardHeader pb={0}>
            <Heading size="md" color={headingColor}>File Management</Heading>
          </CardHeader>
          <CardBody>
            <TableContainer>
              <Table size="sm" variant="striped" colorScheme="gray">
                <Thead>
                  <Tr>
                    <Th fontWeight="bold">File</Th>
                    <Th fontWeight="bold">Type</Th>
                    <Th fontWeight="bold">Size</Th>
                    <Th fontWeight="bold">Uploaded By</Th>
                    <Th fontWeight="bold">Uploaded At</Th>
                    <Th fontWeight="bold">Actions</Th>
                  </Tr>
                </Thead>
                <Tbody>
                  {files.length === 0 ? (
                    <Tr><Td colSpan={6} textAlign="center">No files found.</Td></Tr>
                  ) : files.map(file => (
                    <Tr key={file._id} _hover={{ bg: tableRowHover }}>
                      <Td>
                        <HStack>
                          <Icon as={getFileIcon(file.fileType)} color="blue.400" />
                          <Text>{file.fileName}</Text>
                          {file.fileUrl && (
                            <IconButton
                              as="a"
                              href={file.fileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label="Download"
                              icon={<FiDownload />}
                              size="xs"
                              colorScheme="blue"
                              variant="ghost"
                              ml={1}
                            />
                          )}
                        </HStack>
                      </Td>
                      <Td>{file.fileType}</Td>
                      <Td>{formatFileSize(file.fileSize)}</Td>
                      <Td>{file.uploadedBy?.email || 'Unknown'}</Td>
                      <Td>{new Date(file.createdAt).toLocaleDateString()}</Td>
                      <Td>
                        <IconButton
                          size="xs"
                          colorScheme="red"
                          variant="outline"
                          aria-label="Delete file"
                          icon={<FiTrash2 />}
                          onClick={() => handleDeleteFile(file._id)}
                        />
                      </Td>
                    </Tr>
                  ))}
                </Tbody>
              </Table>
            </TableContainer>
          </CardBody>
        </Card>

        {/* Coupon Management */}
        <Card boxShadow="lg" borderRadius="lg" mt={4}>
          <CardHeader pb={0}>
            <HStack justify="space-between">
              <Heading size="md" color={headingColor}>Coupon Management</Heading>
              <Button colorScheme="blue" onClick={onOpen}>Create Coupon</Button>
            </HStack>
          </CardHeader>
          <CardBody>
            <TableContainer>
              <Table size="sm" variant="striped" colorScheme="gray">
                <Thead>
                  <Tr>
                    <Th fontWeight="bold">Code</Th>
                    <Th fontWeight="bold">Discount</Th>
                    <Th fontWeight="bold">Uses</Th>
                    <Th fontWeight="bold">Valid From</Th>
                    <Th fontWeight="bold">Valid Until</Th>
                    <Th fontWeight="bold">Status</Th>
                    <Th fontWeight="bold">Actions</Th>
                  </Tr>
                </Thead>
                <Tbody>
                  {coupons.length === 0 ? (
                    <Tr><Td colSpan={7} textAlign="center">No coupons found.</Td></Tr>
                  ) : coupons.map(coupon => (
                    <Tr key={coupon._id} _hover={{ bg: tableRowHover }}>
                      <Td>{coupon.code}</Td>
                      <Td>{coupon.discountPercentage}%</Td>
                      <Td>{coupon.currentUses} / {coupon.maxUses}</Td>
                      <Td>{new Date(coupon.validFrom).toLocaleDateString()}</Td>
                      <Td>{new Date(coupon.validUntil).toLocaleDateString()}</Td>
                      <Td>
                        <Badge colorScheme={
                          !coupon.isActive
                            ? 'red'
                            : coupon.currentUses >= coupon.maxUses
                            ? 'orange'
                            : new Date() > new Date(coupon.validUntil)
                            ? 'red'
                            : 'green'
                        }>
                          {!coupon.isActive
                            ? 'Inactive'
                            : coupon.currentUses >= coupon.maxUses
                            ? 'Max Uses Reached'
                            : new Date() > new Date(coupon.validUntil)
                            ? 'Expired'
                            : 'Active'}
                        </Badge>
                      </Td>
                      <Td>
                        <HStack>
                          <Button size="xs" colorScheme="yellow" variant="outline" onClick={() => handleEditCoupon(coupon)}>
                            Edit
                          </Button>
                      <Button 
                            size="xs"
                        colorScheme="red" 
                            variant="outline"
                            onClick={() => handleDeleteCoupon(coupon._id)}
                            isLoading={deleteCouponLoadingId === coupon._id}
                      >
                            Delete
                      </Button>
                        </HStack>
                    </Td>
                  </Tr>
                ))}
              </Tbody>
            </Table>
          </TableContainer>
          </CardBody>
        </Card>
      </VStack>

      {/* Create Coupon Modal */}
      <Modal isOpen={isOpen} onClose={onClose}>
        <ModalOverlay />
        <ModalContent>
          <ModalHeader>Create New Coupon</ModalHeader>
          <ModalCloseButton />
          <ModalBody>
            <VStack spacing={4}>
              <FormControl isRequired>
                <FormLabel>Coupon Code</FormLabel>
                <Input
                  value={newCoupon.code}
                  onChange={(e) =>
                    setNewCoupon({ ...newCoupon, code: e.target.value.toUpperCase() })
                  }
                  placeholder="Enter coupon code"
                />
              </FormControl>
              <FormControl isRequired>
                <FormLabel>Discount Percentage</FormLabel>
                <NumberInput
                  min={1}
                  max={100}
                  value={newCoupon.discountPercentage}
                  onChange={(value) =>
                    setNewCoupon({ ...newCoupon, discountPercentage: Number(value) })
                  }
                >
                  <NumberInputField />
                  <NumberInputStepper>
                    <NumberIncrementStepper />
                    <NumberDecrementStepper />
                  </NumberInputStepper>
                </NumberInput>
              </FormControl>
              <FormControl isRequired>
                <FormLabel>Maximum Uses</FormLabel>
                <NumberInput
                  min={1}
                  value={newCoupon.maxUses}
                  onChange={(value) =>
                    setNewCoupon({ ...newCoupon, maxUses: Number(value) })
                  }
                >
                  <NumberInputField />
                  <NumberInputStepper>
                    <NumberIncrementStepper />
                    <NumberDecrementStepper />
                  </NumberInputStepper>
                </NumberInput>
              </FormControl>
              <FormControl isRequired>
                <FormLabel>Valid From</FormLabel>
                <Input
                  type="date"
                  value={newCoupon.validFrom}
                  onChange={(e) =>
                    setNewCoupon({ ...newCoupon, validFrom: e.target.value })
                  }
                />
              </FormControl>
              <FormControl isRequired>
                <FormLabel>Valid Until</FormLabel>
                <Input
                  type="date"
                  value={newCoupon.validUntil}
                  onChange={(e) =>
                    setNewCoupon({ ...newCoupon, validUntil: e.target.value })
                  }
                />
              </FormControl>
            </VStack>
          </ModalBody>
          <ModalFooter>
            <Button variant="ghost" mr={3} onClick={onClose}>
              Cancel
            </Button>
            <Button
              colorScheme="blue"
              onClick={handleCreateCoupon}
              isLoading={isCreatingCoupon}
            >
              Create
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      {/* Edit Coupon Modal */}
      <Modal isOpen={isEditingCoupon} onClose={() => setIsEditingCoupon(false)}>
        <ModalOverlay />
        <ModalContent>
          <ModalHeader>Edit Coupon</ModalHeader>
          <ModalCloseButton />
          <ModalBody>
            {editingCoupon && (
              <form onSubmit={handleEditCouponSubmit}>
                <VStack spacing={4} pb={4}>
                  <FormControl isRequired>
                    <FormLabel>Coupon Code</FormLabel>
                    <Input
                      value={editingCoupon.code}
                      onChange={e => setEditingCoupon({ ...editingCoupon, code: e.target.value })}
                    />
                  </FormControl>
                  <FormControl isRequired>
                    <FormLabel>Discount (%)</FormLabel>
                    <NumberInput
                      value={editingCoupon.discountPercentage}
                      onChange={value => setEditingCoupon({ ...editingCoupon, discountPercentage: Number(value) })}
                      min={0}
                      max={100}
                    >
                      <NumberInputField />
                      <NumberInputStepper>
                        <NumberIncrementStepper />
                        <NumberDecrementStepper />
                      </NumberInputStepper>
                    </NumberInput>
                  </FormControl>
                  <FormControl isRequired>
                    <FormLabel>Max Uses</FormLabel>
                    <NumberInput
                      value={editingCoupon.maxUses}
                      onChange={value => setEditingCoupon({ ...editingCoupon, maxUses: Number(value) })}
                      min={1}
                    >
                      <NumberInputField />
                      <NumberInputStepper>
                        <NumberIncrementStepper />
                        <NumberDecrementStepper />
                      </NumberInputStepper>
                    </NumberInput>
                  </FormControl>
                  <FormControl isRequired>
                    <FormLabel>Valid From</FormLabel>
                    <Input
                      type="date"
                      value={editingCoupon.validFrom ? new Date(editingCoupon.validFrom).toISOString().split('T')[0] : ''}
                      onChange={e => setEditingCoupon({ ...editingCoupon, validFrom: e.target.value })}
                    />
                  </FormControl>
                  <FormControl isRequired>
                    <FormLabel>Valid Until</FormLabel>
                    <Input
                      type="date"
                      value={editingCoupon.validUntil ? new Date(editingCoupon.validUntil).toISOString().split('T')[0] : ''}
                      onChange={e => setEditingCoupon({ ...editingCoupon, validUntil: e.target.value })}
                    />
                  </FormControl>
                  <Button type="submit" colorScheme="blue" width="full" isLoading={editCouponLoading}>
                    Save Changes
                  </Button>
                </VStack>
              </form>
            )}
          </ModalBody>
        </ModalContent>
      </Modal>
    </Container>
  );
};

export default AdminDashboard;
