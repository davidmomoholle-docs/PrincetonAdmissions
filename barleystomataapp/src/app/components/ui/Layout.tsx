import React from 'react'
import { Box } from '@chakra-ui/react'
import { Header } from './Header'

interface LayoutProps {
  children: React.ReactNode
}

export const Layout = ({ children }: LayoutProps) => {
  return (
    <Box minH="100vh" bg="gray.50">
      <Header />
      <Box as="main" py={8}>
        {children}
      </Box>
    </Box>
  )
} 