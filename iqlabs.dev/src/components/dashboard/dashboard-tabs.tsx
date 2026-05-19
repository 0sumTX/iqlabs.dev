import sounds from '@/lib/soundEffects'

type TabType = 'uploads' | 'inbox' | 'stats' | 'upload' | 'daily'

interface Tab {
  id: TabType
  label: string
  icon: string
}

interface DashboardTabsProps {
  activeTab: TabType
  onTabChange: (tab: TabType) => void
  mobile?: boolean
}

const tabs: Tab[] = [
  { id: 'uploads', label: 'Files', icon: 'FILES' },
  { id: 'inbox', label: 'Messages', icon: 'CHAT' },
  { id: 'stats', label: 'Stats', icon: 'STATS' },
  { id: 'daily', label: 'Feed', icon: 'ZO' },
  { id: 'upload', label: 'Upload', icon: 'UPLOAD' },
]

export function DashboardTabs({ activeTab, onTabChange, mobile = false }: DashboardTabsProps) {
  const handleTabClick = (tabId: TabType) => {
    sounds.click()
    onTabChange(tabId)
  }

  if (mobile) {
    // Mobile bottom navigation
    return (
      <div className="bg-[#000000] border-t-2 border-[#a1ffa1] backdrop-blur-sm" style={{ boxShadow: '0 -2px 15px rgba(0, 255, 0, 0.3)' }}>
        <div className="grid grid-cols-5 gap-0">
          {tabs.map((tab) => (
            <button
            onMouseEnter={() => {sounds.beep()}}
              key={tab.id}
              onClick={() => handleTabClick(tab.id)}
              className="flex flex-col items-center justify-center py-4 px-2 min-h-[56px] transition-all duration-200"
              style={{
                fontFamily: "'bitArray-A2', monospace",
                color: activeTab === tab.id ? '#d1ffd1' : 'rgba(0, 255, 0, 0.5)',
                borderTop: activeTab === tab.id ? '4px solid #d1ffd1' : '4px solid transparent',
                background: activeTab === tab.id ? 'rgba(0, 255, 0, 0.05)' : 'transparent',
                textShadow: activeTab === tab.id ? '0 0 10px rgba(0, 255, 0, 0.8)' : 'none',
              }}
            >
              <span className="text-xs font-bold mb-1">{tab.icon}</span>
              <span className="text-xs font-bold">{tab.label}</span>
            </button>
          ))}
        </div>
      </div>
    )
  }

  // Desktop top navigation
  return (
    <div>
      <div className="max-w-7xl mx-auto px-4">
        <div  className="flex gap-2">
          {tabs.map((tab) => (
            <button
              key={tab.id}
             
              onClick={() => handleTabClick(tab.id)}
              className="flex items-center gap-2 px-6 py-4 min-h-[48px] transition-all duration-200 hover:bg-[rgba(0,255,0,0.03)]"
              style={{
                fontFamily: "'bitArray-A2', monospace",
                fontSize: '18px',
                color: activeTab === tab.id ? '#d1ffd1' : 'rgba(0, 255, 0, 0.6)',
                borderBottom: activeTab === tab.id ? '4px solid #d1ffd1' : '4px solid transparent',
                background: activeTab === tab.id ? 'rgba(0, 255, 0, 0.05)' : 'transparent',
                textShadow: activeTab === tab.id ? '0 0 10px rgba(0, 255, 0, 0.8)' : 'none',
                fontWeight: activeTab === tab.id ? 'bold' : 'normal',
              }}
            >
              <span className="text-sm font-bold opacity-60">{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
