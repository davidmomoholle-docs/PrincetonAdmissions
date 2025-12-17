import React from 'react'
import { Box } from '@chakra-ui/react'
import Head from 'next/head'

interface LayoutProps {
  children: React.ReactNode
}

export const Layout: React.FC<LayoutProps> = ({ children }) => {
  return (
    <Box minH="100vh" display="flex" flexDirection="column" w="100vw" maxW="100vw" overflow="hidden">
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      
      <Box as="main" flex="1" w="full" p={0}>
        {children}
      </Box>
    </Box>
  )
} 