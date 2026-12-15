import type { PluginClientContext, PluginHostProps } from '@getpaseo/plugin/client'
import { useHosts } from '@getpaseo/plugin/client'
import { useLayoutEffect } from 'react'
import { Platform } from 'react-native'
import { connect } from './client/web'

function Clipboard({ host }: PluginHostProps) {
  const online = useHosts().some(h => h.serverId === host.id && h.status === 'online')
  useLayoutEffect(() => {
    if (online && Platform.OS === 'web') return connect(host.id)
  }, [host.id, online])
  return null
}

export default function contribute(client: PluginClientContext) {
  return client.addComposerItem({ id: 'finder-paste', Component: Clipboard })
}
