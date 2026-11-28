/**
 * @file Taro application entry file
 */

import type {PropsWithChildren} from 'react'
import type React from 'react'

import './app.scss'
import {AuthProvider} from '@/contexts/AuthContext'

const App: React.FC = ({children}: PropsWithChildren<unknown>) => {
  return <AuthProvider>{children}</AuthProvider>
}

export default App
