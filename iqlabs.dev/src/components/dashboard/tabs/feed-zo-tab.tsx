import { useState, useEffect } from 'react'
import sounds from '@/lib/soundEffects'
import {  Frame, GroupBox, Toolbar, Window, WindowHeader } from 'react95'


type FoodType = 'energy' | 'pizza' | 'tteokbokki'
type ZoNeed = 'tired' | 'hungry' | 'lonely'

interface FeedState {
  lastFedDate: string
  todaysFed: boolean
  totalZoPoints: number
  totalFeedings: number
  zoMood: 'idle' | 'energized' | 'happy' | 'loved'
  showEmote: boolean
  currentNeed: ZoNeed
  showResult: boolean
  lastResult: 'correct' | 'wrong' | null
}

export function FeedZoTab() {
  const feedZoText = String.raw`                                                                                                                                                                                                        
  ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░                                                                                                            
  ░███████████████████████████████████████████░░░       ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░ ░░░░░░░░░░░░░░░░ ░░░░░░░░░░░░░░░░░░░░░░      
  ░██████████████████████████████████████████████░░░░   ░██████████████████████████████████████████████████░ ███████████████░ ░████████████████████░     
  ░██████████████████████████████████████████████████░░░░██████████████████████████████████████████████████░ ███████████████░ ░████████████████████░      
  ░████████████████████████████████████████████████████████████████████████████████████████████████████████░ ███████████████░ ░████████████████████░    
  ░████████████████████████████████████████████████████████████████████████████████████████████████████████░ ███████████████░ ░████████████████████░      
  ░████████████████████████████████████████████████████████████████████████████████████████████████████████░ ███████████████░ ░████████████████████░     
  ░████████████████████████████████████████████████████████████████████████████████████████████████████████░ ███████████████░ ░████████████████████░      
  ░██████████████████████████████████████████████████████████████████████░░░░░░░░░░░░░░░░░░████████████████░ ███████████████░ ░████████████████████░      
  ░████████████████████░░░░░░░░░░░░░░████████████████████████████████████░                ░████████████████░ ███████████████░ ░████████████████████░  ░░░░░░░░░░░░░░░                ░░░░░░░░░░░░░░░░   
  ░████████████████████░             ░░░█████████████████████████████████░                ░████████████████░ ███████████████░ ░████████████████████░ ░███████████████░              ░███████████████░   
  ░████████████████████░                ░░░██████████████████████████████░                ░████████████████░ ███████████████░ ░████████████████████░ ░███████████████░              ░███████████████░   
  ░████████████████████░                   ░░░███████████████████████████░░░░░░░░░░░░░░░░░░████████████████░ ███████████████░ ░████████████████████░ ░███████████████░              ░███████████████░   
  ░████████████████████░                     ░█████████████████████████████████████████████████████████████░ ███████████████░ ░████████████████████░ ░███████████████░              ░███████████████░   
  ░████████████████████░                     ░█████████████████████████████████████████████████████████████░ ███████████████░ ░████████████████████░ ░███████████████░              ░███████████████░   
  ░████████████████████░                     ░████████████████████░░███████████████████████████████████████░ ███████████████░ ░████████████████████░ ░███████████████░              ░███████████████░   
  ░████████████████████░                     ░████████████████████░░███████████████████████████████████████░ ███████████████░ ░████████████████████░ ░███████████████░              ░███████████████░   
  ░████████████████████░                     ░████████████████████░░███████████████████████████████████████░ ███████████████░ ░████████████████████░ ░███████████████░              ░███████████████░   
  ░████████████████████░                     ░████████████████████░░███████████████████████████████████████░ ███████████████░ ░████████████████████░ ░███████████████░              ░███████████████░   
  ░████████████████████░                     ░████████████████████░░█████░░░░░░░░░░░░░░░░░░████████████████░ ███████████████░ ░████████████████████░ ░███████████████░░            ░░███████████████░   
  ░████████████████████░                     ░████████████████████░░█████░                ░████████████████░ ███████████████░ ░████████████████████░ ░█████████████████░░       ░░░█████████████████░   
  ░████████████████████░                     ░████████████████████░░█████░                ░████████████████░ ███████████████░ ░████████████████████░  ░░█████████████████░░░  ░░░█████████████████░░    
  ░████████████████████░                     ░████████████████████░░█████░                ░████████████████░ ███████████████░ ░████████████████████░    ░░░░████████████████░░████████████████░░░░      
  ░████████████████████░                     ░████████████████████░░█████░                ░████████████████░ ███████████████░ ░████████████████████░        ░░░░███████████████████████████░░░          
  ░████████████████████░                     ░████████████████████░░█████░                ░████████████████░ ███████████████░ ░████████████████████░            ░░░████████████████████░░░░             
  ░████████████████████░                  ░░░█████████████████████░░█████░                ░████████████████░░███████████████░ ░████████████████████░               ░░░██████████████░░░                 
  ░████████████████████░              ░░░░████████████████████████░░█████░                ░████████████░░░░░░███████████████░ ░████████████████████░                 ░██████████████░                   
  ░████████████████████░░░░░░░░░░░░░░░░███████████████████████████░░█████░                ░████████░░░░    ░████████████████░ ░████████████████████░                 ░██████████████░                   
  ░███████████████████████████████████████████████████████████████░░█████░                ░█████░░░░       ░████████████████░ ░████████████████████░░░░░░░░░░░░░░░░░ ░██████████████░                   
  ░███████████████████████████████████████████████████████████████░ ░░░░█░                ░█░░░░           ░████████████████░ ░█████████████████████████████████████░░██████████████░                   
  ░███████████████████████████████████████████████████████████████░     ░░                 ░               ░░░░░░░░░░░░░░░░░░ ░█████████████████████████████████████░░██████████████░                   
  ░███████████████████████████████████████████████████████████░░░░                                                            ░░████████████████████████████████████░░██████████████░                   
  ░████████████████████████████████████████████████████████░░░                                                                  ░░░░████████████████████████████████░░██████████████░                   
  ░████████████████████████████████████████████████████░░░░                                                                         ░░░░████████████████████████████░░██████████████░                   
  ░██████████████████████████████████████████████████░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░   
  ░█████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████████░   
  ░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░░   
                                                                                                                                                                                                        
                                                                                                                                                                                                        `
  const [feedState, setFeedState] = useState<FeedState>({
    lastFedDate: '',
    todaysFed: false,
    totalZoPoints: 0,
    totalFeedings: 0,
    zoMood: 'idle',
    showEmote: false,
    currentNeed: 'tired',
    showResult: false,
    lastResult: null,
  })

  const [hoveredFood, setHoveredFood] = useState<FoodType | null>(null)

  useEffect(() => {
    loadFeedState()
  }, [])

  const loadFeedState = () => {
    const today = new Date().toISOString().split('T')[0]
    const lastFed = localStorage.getItem('zoLastFed') || ''
    const todaysFed = lastFed === today
    const totalZoPoints = parseInt(localStorage.getItem('totalZoPoints') || '0')
    const totalFeedings = parseInt(localStorage.getItem('zoTotalFeedings') || '0')

    // Randomize Zo's need each day
    const needs: ZoNeed[] = ['tired', 'hungry', 'lonely']
    const randomNeed = needs[Math.floor(Math.random() * needs.length)]

    setFeedState({
      lastFedDate: lastFed,
      todaysFed,
      totalZoPoints,
      totalFeedings,
      zoMood: 'idle',
      showEmote: false,
      currentNeed: randomNeed,
      showResult: false,
      lastResult: null,
    })
  }

  const resetDailyLimit = () => {
    localStorage.removeItem('zoLastFed')
    loadFeedState()
    sounds.click()
  }

  const feedZo = (foodType: FoodType) => {
    if (feedState.todaysFed) return

    const today = new Date().toISOString().split('T')[0]

    // Check if correct food was given
    const correctMatch =
      (feedState.currentNeed === 'tired' && foodType === 'energy') ||
      (feedState.currentNeed === 'hungry' && foodType === 'pizza') ||
      (feedState.currentNeed === 'lonely' && foodType === 'tteokbokki')

    if (!correctMatch) {
      // Wrong choice - no points
      sounds.error()

      // Play Zo's disappointed eww sound
      try {
        const zoEwSound = new Audio('/assets/zo-ew.ogg')
        zoEwSound.volume = 0.4
        console.log('🔊 Playing zo-ew sound...')
        zoEwSound
          .play()
          .then(() => console.log(' Zo says: Eww!'))
          .catch((err) => console.error(' Could not play zo-ew sound:', err))
      } catch (err) {
        console.error(' Could not load zo-ew sound:', err)
      }

      setFeedState((prev) => ({
        ...prev,
        showResult: true,
        lastResult: 'wrong',
        todaysFed: true,
        lastFedDate: today,
        zoMood: 'idle',
        showEmote: false,
      }))

      // Save that they fed today (even though wrong)
      localStorage.setItem('zoLastFed', today)

      // Hide result after 3 seconds
      setTimeout(() => {
        setFeedState((prev) => ({ ...prev, showResult: false }))
      }, 3000)
      return
    }

    // Correct choice!
    sounds.success()

    // Play Zo's special wow sound
    try {
      const zoWowSound = new Audio('/assets/zo-wow.ogg')
      zoWowSound.volume = 0.7
      console.log('🔊 Playing zo-wow sound...')
      zoWowSound
        .play()
        .then(() => console.log(' Zo says: WOW!'))
        .catch((err) => console.error(' Could not play zo-wow sound:', err))
    } catch (err) {
      console.error(' Could not load zo-wow sound:', err)
    }

    // Determine mood based on food
    let mood: FeedState['zoMood'] = 'idle'
    if (foodType === 'energy') mood = 'energized'
    else if (foodType === 'pizza') mood = 'happy'
    else if (foodType === 'tteokbokki') mood = 'loved'

    // Award Zo Points
    const zoPointsEarned = 50
    const newTotalZoPoints = feedState.totalZoPoints + zoPointsEarned
    const newTotalFeedings = feedState.totalFeedings + 1

    // Save to localStorage
    localStorage.setItem('zoLastFed', today)
    localStorage.setItem('totalZoPoints', newTotalZoPoints.toString())
    localStorage.setItem('zoTotalFeedings', newTotalFeedings.toString())

    // Update state and show emote
    setFeedState({
      lastFedDate: today,
      todaysFed: true,
      totalZoPoints: newTotalZoPoints,
      totalFeedings: newTotalFeedings,
      zoMood: mood,
      showEmote: true,
      currentNeed: feedState.currentNeed,
      showResult: true,
      lastResult: 'correct',
    })

    // Hide emote after 3 seconds
    setTimeout(() => {
      setFeedState((prev) => ({ ...prev, showEmote: false, showResult: false, zoMood: 'idle' }))
    }, 3000)
  }

  return (
    <div className="w-full h-full overflow-y-auto p-6 flex justify-center">
      <GroupBox label="Zomagotchi" className="w-full max-w-5xl mx-auto px-4 py-4 sm:py-8">
        {/* Header */}

        <Toolbar className="w-full" style={{ justifyContent: 'space-between' }}>
          <WindowHeader
            className="mr-8 text-xl sm:text-2xl md:text-3xl font-bold feed-zo-title whitespace-nowrap"
          >
            &gt; FEED_ZO
          </WindowHeader>
          <div className="flex flex-wrap gap-5 sm:gap-6 md:gap-8 justify-end">
            <GroupBox label="ZO_POINTS" className="text-center min-w-[120px] sm:min-w-[140px]">
              <div
                className="text-lg sm:text-2xl md:text-3xl font-bold feed-zo-stats"
                style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}
              >
                {feedState.totalZoPoints}
              </div>
            </GroupBox>
            <GroupBox label="FEEDINGS" className="text-center min-w-[120px] sm:min-w-[140px]">
              <div
                className="text-lg sm:text-2xl md:text-3xl font-bold feed-zo-stats"
                style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}
              >
                {feedState.totalFeedings}
              </div>
            </GroupBox>
          </div>
        </Toolbar>
        {/* Zo Character Display */}
        <div className="flex flex-col lg:flex-row mt-5">
          <Frame
            className="rounded-none w-full text-center relative overflow-hidden"
            style={{ background: 'black' }}
          >
            <div className="relative z-10">
              {/* Zo Character */}

              <div className="mt-2">
                <ZoCharacter mood={feedState.zoMood} showEmote={feedState.showEmote} />
              </div>

              {/* Status Text - Tamagotchi style */}
              <GroupBox label="Status">
                <div
                  className="text-sm sm:text-xl md:text-2xl lg:text-3xl mb-2 flex justify-center gap-2 px-2"
                  style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}
                >
                  {feedState.showResult && feedState.lastResult === 'wrong' && (
                    <>

                      WRONG_CHOICE • TRY_AGAIN_TOMORROW
                    </>
                  )}
                  {feedState.showResult && feedState.lastResult === 'correct' && (
                    <>

                      PERFECT • ZO_IS_HAPPY
                    </>
                  )}
                  {!feedState.showResult && feedState.todaysFed && <>ZO_IS_SATISFIED • COME_BACK_TOMORROW</>}
                  {!feedState.showResult && !feedState.todaysFed && (
                    <>
                      {feedState.currentNeed === 'tired' && (
                        <>

                          ZO_IS_TIRED
                        </>
                      )}
                      {feedState.currentNeed === 'hungry' && (
                        <>

                          ZO_IS_HUNGRY
                        </>
                      )}
                      {feedState.currentNeed === 'lonely' && (
                        <>

                          ZO_IS_LONELY
                        </>
                      )}
                    </>
                  )}
                </div>
                <div className="flex-col flex px-2">
                  <Frame variant="inside" className="text-xs sm:text-base md:text-lg lg:text-xl">
                    {feedState.showResult && feedState.lastResult === 'wrong' && 'NO POINTS EARNED'}
                    {feedState.showResult && feedState.lastResult === 'correct' && '+50 ZO POINTS EARNED!'}
                    {!feedState.showResult && feedState.todaysFed && '+50 ZO POINTS'}
                    {!feedState.showResult && !feedState.todaysFed && 'CHOOSE THE RIGHT ITEM FOR +50 ZO POINTS'}
                  </Frame>

                  {/* Hidden reset button for testing */}
                  {feedState.todaysFed && (
                    <button
                      onClick={resetDailyLimit}
                      onMouseEnter={() => sounds.hover()}
                      className="mt-4 text-xs opacity-30 hover:opacity-100 transition-opacity"
                      style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}
                    >
                      [DEBUG: RESET_DAILY_LIMIT]
                    </button>
                  )}
                </div>
              </GroupBox>
            </div>
          </Frame>

          <Window className="relative rounded-none p-5" style={{background: 'black'}}>
            <WindowHeader className="mb-2">&gt; ABOUT_ZO:</WindowHeader>
            <div className="" style={{ fontSize: '12px', color: '#d1ffd1'}}>
              <div>• ZO IS OUR FOUNDER WHO CODES 24/7</div>
            <br/>
              <div>• FEED HER ONCE PER DAY SO SHE CAN KEEP COOKING</div>
              <br/>
              <div>• EACH FEEDING EARNS YOU +50 ZO POINTS</div>
              <br/>
              <div>• COME BACK EVERY DAY TO KEEP ZO HAPPY</div>
            </div>
          </Window>
        </div>

        {/* Food Selection */}
        {!feedState.todaysFed && (
          <GroupBox label="Foods" className="bg-[#00ff22] grid grid-cols-3 gap-3 sm:gap-4 md:gap-6" style={{marginTop:'20px',marginBottom:'20px'}}>
            {/* Energy Drink */}
            <Frame variant='field'
              onClick={() => feedZo('energy')}
              onMouseEnter={() => {
                sounds.hover()
                setHoveredFood('energy')
              }}
              onMouseLeave={() => setHoveredFood(null)}
              className="p-4 sm:p-6 md:p-10 text-center hover:bg-[#d1ffd1] hover:text-black transition-all"
              style={{
                background: hoveredFood === 'energy' ? '#00ff22' : '',
                color: hoveredFood === 'energy' ? 'black' : '#d1ffd1',
              }}
            >
              <div className="mb-2 sm:mb-3 md:mb-4">
                <EnergyDrinkIcon mobile={true} />
              </div>
              <div
                className="text-sm sm:text-xl md:text-2xl font-bold mb-1 md:mb-2"
                style={{ fontFamily: "'bitArray-A2', monospace" }}
              >
                ENERGY
              </div>
              <div
                className="text-xs sm:text-sm md:text-base hidden sm:block"
                style={{ fontFamily: "'bitArray-A2', monospace", opacity: 0.7 }}
              >
                For when Zo is tired
              </div>
            </Frame>

            {/* Pizza */}
            <Frame variant='field'
              onClick={() => feedZo('pizza')}
              onMouseEnter={() => {
                sounds.hover()
                setHoveredFood('pizza')
              }}
              onMouseLeave={() => setHoveredFood(null)}
              className="p-4 sm:p-6 md:p-10 text-center hover:bg-[#d1ffd1] hover:text-black transition-all"
              style={{
                background: hoveredFood === 'pizza' ? '#00ff22' : '',
                color: hoveredFood === 'pizza' ? 'black' : '#d1ffd1',
              }}
            >
              <div className="mb-2 sm:mb-3 md:mb-4">
                <PizzaIcon mobile={true} />
              </div>
              <div
                className="text-sm sm:text-xl md:text-2xl font-bold mb-1 md:mb-2"
                style={{ fontFamily: "'bitArray-A2', monospace" }}
              >
                PIZZA
              </div>
              <div
                className="text-xs sm:text-sm md:text-base hidden sm:flex items-center justify-center gap-2"
                style={{ fontFamily: "'bitArray-A2', monospace", opacity: 0.7 }}
              >
                For when Zo is hungry
              </div>
            </Frame>

            {/* Tteokbokki */}
            <Frame variant='field'
              onClick={() => feedZo('tteokbokki')}
              onMouseEnter={() => {
                sounds.hover()
                setHoveredFood('tteokbokki')
              }}
              onMouseLeave={() => setHoveredFood(null)}
              className="p-4 sm:p-6 md:p-10 text-center hover:bg-[#d1ffd1] hover:text-black transition-all"
              style={{
                background: hoveredFood === 'tteokbokki' ? '#00ff22' : '',
                color: hoveredFood === 'tteokbokki' ? 'black' : '#d1ffd1',
              }}
            >
              <div className="mb-2 sm:mb-3 md:mb-4">
                <TteokbokkiIcon mobile={true} />
              </div>
              <div
                className="text-sm sm:text-xl md:text-2xl font-bold mb-1 md:mb-2"
                style={{ fontFamily: "'bitArray-A2', monospace" }}
              >
                TTEOK
              </div>
              <div
                className="text-xs sm:text-sm md:text-base hidden sm:flex items-center justify-center gap-2"
                style={{ fontFamily: "'bitArray-A2', monospace", opacity: 0.7 }}
              >
                Zo feels loved
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 16 16"
                  className="inline-block md:w-4 md:h-4"
                  style={{ display: 'inline-block' }}
                >
                  <path
                    d="M 8 14 L 3 9 Q 1 7 3 5 Q 5 3 7 5 L 8 6 L 9 5 Q 11 3 13 5 Q 15 7 13 9 Z"
                    fill="none"
                    stroke="#d1ffd1"
                    strokeWidth="1.5"
                  />
                </svg>
              </div>
            </Frame>
          </GroupBox>
        )}

        <style>{`
        .terminal-container {
          background: rgba(0, 0, 0, 0.85);
          border: 2px solid #d1ffd1;
          box-shadow: 0 0 15px rgba(0, 255, 0, 0.3), inset 0 0 10px rgba(0, 255, 0, 0.05);
        }

        .terminal-button {
          background: rgba(0, 0, 0, 0.85);
          border: 2px solid #d1ffd1;
          box-shadow: 0 0 10px rgba(0, 255, 0, 0.2);
          color: #d1ffd1;
        }

        .terminal-button:hover {
          box-shadow: 0 0 20px rgba(0, 255, 0, 0.5);
        }

        @keyframes typing {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-2px); }
        }

        @keyframes energized {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.1); }
        }

        @keyframes bounce {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-10px); }
        }

        @keyframes heartbeat {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.15); }
        }

        .feed-zo-title {
          text-shadow: 0 0 5px rgba(0, 255, 0, 0.3);
        }

        @media (min-width: 640px) {
          .feed-zo-title {
            text-shadow: 0 0 10px rgba(0, 255, 0, 0.5);
          }
        }

        .feed-zo-stats {
          text-shadow: 0 0 5px rgba(0, 255, 0, 0.3);
        }

        @media (min-width: 640px) {
          .feed-zo-stats {
            text-shadow: 0 0 10px rgba(0, 255, 0, 0.5);
          }
        }
      `}</style>

        {/* ZO Store */}
        <div className="mt-8 pt-6  flex justify-center">
          <Frame variant='field' className="w-full ">
            <div className="text-center mb-4">
              <h3 className="text-2xl font-bold mb-2">ZO_STORE</h3>
              <Frame variant="well">
                <h4 className="text-lg">COMING_SOON</h4>
              </Frame>
            </div>

            <Frame variant="inside" className="mx-4 mb-6 py-6 text-center">
              <div
                className="text-xl font-bold"
                style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}
              >
                COMING_SOON
              </div>
            </Frame>
          </Frame>
        </div>
      </GroupBox>
    </div>
  )
}

// Zo Character Component
function ZoCharacter({ mood, showEmote }: { mood: FeedState['zoMood']; showEmote: boolean }) {
  return (
    <div className="flex flex-col items-center gap-4">
      {/* Character */}
      <img
        src="/assets/zo.png"
        alt="Zo"
        className="w-64 h-64 sm:w-80 sm:h-80 md:w-96 md:h-96"
        style={{
          animation:
            mood === 'energized'
              ? 'energized 0.5s infinite'
              : mood === 'happy'
                ? 'bounce 0.6s ease-in-out 3'
                : mood === 'loved'
                  ? 'heartbeat 0.8s ease-in-out 3'
                  : 'typing 2s ease-in-out infinite',
          imageRendering: 'pixelated',
        }}
      />

      {/* Emote */}
      {showEmote && (
        <div
          className="text-4xl flex items-center gap-3 mb-4"
          style={{
            animation: 'bounce 0.5s ease-in-out',
            fontFamily: "'bitArray-A2', monospace",
            color: '#d1ffd1',
            textShadow: '0 0 10px rgba(0, 255, 0, 0.8)',
          }}
        >
          {mood === 'energized' && (
            <WindowHeader>
              &gt; ENERGIZED!
            </WindowHeader>
          )}
          {mood === 'happy' && (
            <WindowHeader>
              &gt; YUM!
            </WindowHeader>
          )}
          {mood === 'loved' && (
            <WindowHeader>
             &gt; LOVE IT!
            </WindowHeader>
          )}
        </div>
      )}
    </div>
  )
}

// Food Icons
function EnergyDrinkIcon({ mobile }: { mobile?: boolean }) {
  const size = mobile ? '60' : '80'
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" className="mx-auto">
      {/* Can body */}
      <rect x="25" y="15" width="30" height="50" fill="black" stroke="#d1ffd1" strokeWidth="2" />
      {/* Top */}
      <rect x="28" y="10" width="24" height="8" fill="black" stroke="#d1ffd1" strokeWidth="2" />
      {/* Lightning bolt */}
      <path d="M 40 25 L 35 40 L 42 40 L 37 55 L 48 35 L 42 35 Z" fill="#d1ffd1" />
      {/* Shine effect */}
      <rect x="47" y="20" width="4" height="8" fill="#d1ffd1" fillOpacity="0.6" />
    </svg>
  )
}

function PizzaIcon({ mobile }: { mobile?: boolean }) {
  const size = mobile ? '60' : '80'
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" className="mx-auto">
      {/* Pizza slice */}
      <path d="M 40 15 L 15 65 L 65 65 Z" fill="black" stroke="#d1ffd1" strokeWidth="2" />
      {/* Cheese/crust detail */}
      <path d="M 40 20 L 20 60 L 60 60 Z" fill="#d1ffd1" fillOpacity="0.2" />
      {/* Pepperoni */}
      <circle cx="35" cy="40" r="4" fill="#d1ffd1" />
      <circle cx="45" cy="45" r="4" fill="#d1ffd1" />
      <circle cx="40" cy="52" r="4" fill="#d1ffd1" />
    </svg>
  )
}

function TteokbokkiIcon({ mobile }: { mobile?: boolean }) {
  const size = mobile ? '60' : '80'
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" className="mx-auto">
      {/* Bowl */}
      <path d="M 20 45 Q 20 65 40 65 Q 60 65 60 45 L 20 45" fill="black" stroke="#d1ffd1" strokeWidth="2" />
      {/* Rice cakes */}
      <rect x="28" y="35" width="10" height="18" rx="2" fill="black" stroke="#d1ffd1" strokeWidth="2" />
      <rect x="40" y="32" width="10" height="20" rx="2" fill="black" stroke="#d1ffd1" strokeWidth="2" />
      <rect x="52" y="37" width="10" height="16" rx="2" fill="black" stroke="#d1ffd1" strokeWidth="2" />
      {/* Sauce/glow */}
      <ellipse cx="40" cy="50" rx="15" ry="8" fill="#d1ffd1" fillOpacity="0.2" />
      {/* Steam lines */}
      <line x1="32" y1="28" x2="32" y2="20" stroke="#d1ffd1" strokeWidth="2" opacity="0.6" />
      <line x1="45" y1="25" x2="45" y2="17" stroke="#d1ffd1" strokeWidth="2" opacity="0.6" />
      <line x1="57" y1="30" x2="57" y2="22" stroke="#d1ffd1" strokeWidth="2" opacity="0.6" />
    </svg>
  )
}
