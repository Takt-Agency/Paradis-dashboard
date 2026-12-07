import { createContext, useContext } from 'react'
import type { NavSection } from './nav'

// Menu de l'espace courant, partagé avec les pages (icône automatique du titre, recherche)
export const NavContext = createContext<NavSection[]>([])

export const useNavSections = () => useContext(NavContext)
