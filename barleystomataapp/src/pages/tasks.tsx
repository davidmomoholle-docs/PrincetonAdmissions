import React, { useState } from 'react'
import { Container, Heading, Text, VStack, Box, useToast } from '@chakra-ui/react'
import Head from 'next/head'
import { Layout } from '@/app/components/Layout'
import { TaskForm } from '@/app/components/TaskForm'

interface Task {
  id: string
  title: string
  description: string
  priority: 'low' | 'medium' | 'high'
  dueDate: string
  createdAt: string
}

export default function Tasks() {
  const [tasks, setTasks] = useState<Task[]>([])
  const toast = useToast()

  const handleTaskSubmit = (taskData: Omit<Task, 'id' | 'createdAt'>) => {
    const newTask: Task = {
      ...taskData,
      id: Date.now().toString(),
      createdAt: new Date().toISOString(),
    }
    setTasks([...tasks, newTask])
    toast({
      title: 'Task created',
      description: 'Your task has been added successfully',
      status: 'success',
      duration: 3000,
      isClosable: true,
    })
  }

  return (
    <Layout>
      <Head>
        <title>Tasks - AI-Powered Task Management</title>
        <meta name="description" content="View and manage your tasks" />
      </Head>

      <Container maxW="container.xl">
        <VStack spacing={8} align="stretch">
          <Box>
            <Heading as="h1" size="xl" color="brand.700" mb={2}>
              Your Tasks
            </Heading>
            <Text color="gray.600">
              Here you can view and manage all your tasks. The AI assistant will help you prioritize and organize them efficiently.
            </Text>
          </Box>

          <Box bg="white" p={6} borderRadius="lg" boxShadow="sm">
            <Heading as="h2" size="md" mb={4}>
              Create New Task
            </Heading>
            <TaskForm onSubmit={handleTaskSubmit} />
          </Box>

          <Box bg="white" p={6} borderRadius="lg" boxShadow="sm">
            <Heading as="h2" size="md" mb={4}>
              Task List
            </Heading>
            {tasks.length === 0 ? (
              <Text color="gray.500">No tasks yet. Create your first task above!</Text>
            ) : (
              <VStack spacing={4} align="stretch">
                {tasks.map((task) => (
                  <Box
                    key={task.id}
                    p={4}
                    borderWidth="1px"
                    borderRadius="md"
                    borderColor="gray.200"
                  >
                    <Heading as="h3" size="sm" mb={2}>
                      {task.title}
                    </Heading>
                    <Text color="gray.600" mb={2}>
                      {task.description}
                    </Text>
                    <Text fontSize="sm" color="gray.500">
                      Priority: {task.priority} | Due: {task.dueDate || 'No due date'}
                    </Text>
                  </Box>
                ))}
              </VStack>
            )}
          </Box>
        </VStack>
      </Container>
    </Layout>
  )
} 