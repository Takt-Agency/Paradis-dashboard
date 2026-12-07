import { faArrowRightFromBracket, faChevronDown, faRepeat, faUser } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { useAuth, useCurrentUser } from '@/auth/AuthProvider'
import type { UserRole } from '@/domain/types'
import { Avatar } from '@/components/ui/Avatar'
import { Menu, MenuItem } from '@/components/ui/Menu'
import { ROUTES, SPACE_HOME } from '@/lib/routes'

// Menu du compte : profil, changement d'espace (comptes multi-rôles), déconnexion
export function AccountMenu({ space, profilePath }: { space: UserRole; profilePath?: string }) {
  const { t } = useTranslation()
  const user = useCurrentUser()
  const { logout } = useAuth()
  const navigate = useNavigate()
  const otherSpaces = user.roles.filter((r) => r !== space)
  const name = `${user.firstName} ${user.lastName}`
  const roleLabel = user.adminRole ? t(`roles.adminRoles.${user.adminRole}`) : user.partner?.companyName ?? t(`roles.${space}`)

  return (
    <Menu
      trigger={({ toggle, open }) => (
        <button type="button" onClick={toggle} aria-expanded={open} className="flex items-center gap-3 rounded-full py-1 pr-2 pl-1 hover:bg-white/70">
          <Avatar name={name} src={user.avatarUrl} className="size-11 bg-navy-50 text-navy-700 ring-1 ring-navy-100" />
          <span className="hidden text-left sm:block">
            <span className="block text-sm leading-tight font-semibold text-navy-700">{name}</span>
            <span className="block text-xs leading-tight text-navy-400">{roleLabel}</span>
          </span>
          <FontAwesomeIcon icon={faChevronDown} className="hidden text-[0.65rem] text-navy-400 sm:block" />
        </button>
      )}
    >
      {(close) => (
        <>
          <div className="px-3 pt-2 pb-3">
            <p className="text-sm font-semibold text-navy-700">{name}</p>
            <p className="text-xs text-navy-400">{user.email}</p>
          </div>
          {profilePath && (
            <MenuItem onClick={() => (close(), navigate(profilePath))}>
              <FontAwesomeIcon icon={faUser} className="w-4 text-navy-400" />
              {t('app.profile')}
            </MenuItem>
          )}
          {otherSpaces.map((r) => (
            <MenuItem key={r} onClick={() => (close(), navigate(SPACE_HOME[r]))}>
              <FontAwesomeIcon icon={faRepeat} className="w-4 text-navy-400" />
              {t(`app.spaces.${r}`)}
            </MenuItem>
          ))}
          <div className="my-1 border-t border-navy-50" />
          <MenuItem
            danger
            onClick={async () => {
              close()
              await logout()
              navigate(ROUTES.login, { replace: true })
            }}
          >
            <FontAwesomeIcon icon={faArrowRightFromBracket} className="w-4" />
            {t('app.logout')}
          </MenuItem>
        </>
      )}
    </Menu>
  )
}
