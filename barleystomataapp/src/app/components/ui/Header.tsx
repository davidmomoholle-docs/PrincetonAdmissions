import React from 'react'
import { Box, Container, Flex, Heading, Link, Spacer } from '@chakra-ui/react'
import NextLink from 'next/link'

export const Header = () => {
  return (
    <Box as="header" bg="white" boxShadow="sm" py={4}>
      <Container maxW="container.xl">
        <Flex align="center">
          <NextLink href="/" passHref>
            <Link _hover={{ textDecoration: 'none' }}>
              <Heading size="lg" color="brand.700">
                TaskMaster AI
              </Heading>
            </Link>
          </NextLink>
          <Spacer />
          <Flex gap={6}>
            <NextLink href="/tasks" passHref>
              <Link color="gray.600" _hover={{ color: 'brand.500' }}>
                Tasks
              </Link>
            </NextLink>
            <NextLink href="/analytics" passHref>
              <Link color="gray.600" _hover={{ color: 'brand.500' }}>
                Analytics
              </Link>
            </NextLink>
            <NextLink href="/settings" passHref>
              <Link color="gray.600" _hover={{ color: 'brand.500' }}>
                Settings
              </Link>
            </NextLink>
          </Flex>
        </Flex>
      </Container>
    </Box>
  )
} 