/**
 * @file Taro application entry file
 */

import {type PropsWithChildren, useEffect} from 'react'
import type React from 'react'

import './app.scss'
import {AuthProvider} from '@/contexts/AuthContext'
import {startScoreboardSync} from '@/db/scoreboardHistory'

const App: React.FC = ({children}: PropsWithChildren<unknown>) => {
  useEffect(startScoreboardSync, [])
  return <AuthProvider>{children}</AuthProvider>
}

export default App
