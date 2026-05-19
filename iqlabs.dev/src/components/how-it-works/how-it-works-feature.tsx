import { useNavigate } from 'react-router'
import { AnimatedStars } from '@/components/ui/animated-stars'

export default function HowItWorksFeature() {
  const navigate = useNavigate()

  return (
    <>
      <AnimatedStars />
      <div className="min-h-screen relative" style={{ backgroundColor: '#000000' }}>
        {/* Header */}
        <div className="w-full border-b-2 border-b-[#d1ffd1] bg-black/90 backdrop-blur-sm sticky top-0 z-50" style={{ boxShadow: '0 0 15px rgba(0, 255, 0, 0.3)' }}>
          <div className="max-w-7xl mx-auto px-4 py-4 flex justify-between items-center">
            <button
              onClick={() => navigate('/')}
              className="text-xl font-bold hover:brightness-150 transition-all"
              style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1', textShadow: '0 0 10px rgba(0, 255, 0, 0.8)', fontSize: '24px' }}
            >
              &lt; BACK_TO_HOME
            </button>
          </div>
        </div>

        {/* Main Content */}
        <div className="max-w-4xl mx-auto px-4 py-16">
          {/* Title */}
          <div className="text-center mb-16">
            <h1 className="text-5xl sm:text-6xl font-bold mb-4" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1', textShadow: '0 0 20px rgba(0, 255, 0, 0.8)' }}>
              HOW_IT_WORKS
            </h1>
            <p style={{ fontFamily: "'bitArray-A2', monospace", fontSize: '20px', color: '#d1ffd1', opacity: 0.7 }}>
              Understanding Pinocchio's Permanent Storage Architecture
            </p>
          </div>

          {/* Architecture Overview */}
          <div className="terminal-container rounded-none p-8 mb-8">
            <h2 className="text-3xl font-bold mb-4" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}>
              &gt; ARCHITECTURE_OVERVIEW
            </h2>
            <p className="mb-4" style={{ fontFamily: "'bitArray-A2', monospace", fontSize: '18px', color: '#d1ffd1', opacity: 0.8, lineHeight: '1.8' }}>
              Pinocchio is a decentralized file storage protocol built on Solana. Files are broken into chunks, encrypted, and stored directly onchain in Program Derived Addresses (PDAs). This approach ensures permanent, censorship-resistant storage without relying on web2 infrastructure.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6">
              <div className="border-2 border-[#a1ffa1] p-4 text-center">
                <div className="text-2xl font-bold mb-2" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}>
                  STEP 1
                </div>
                <p style={{ fontFamily: "'bitArray-A2', monospace", fontSize: '16px', color: '#d1ffd1', opacity: 0.7 }}>
                  File Upload
                </p>
              </div>
              <div className="border-2 border-[#a1ffa1] p-4 text-center">
                <div className="text-2xl font-bold mb-2" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}>
                  STEP 2
                </div>
                <p style={{ fontFamily: "'bitArray-A2', monospace", fontSize: '16px', color: '#d1ffd1', opacity: 0.7 }}>
                  Chunking & Encryption
                </p>
              </div>
              <div className="border-2 border-[#a1ffa1] p-4 text-center">
                <div className="text-2xl font-bold mb-2" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}>
                  STEP 3
                </div>
                <p style={{ fontFamily: "'bitArray-A2', monospace", fontSize: '16px', color: '#d1ffd1', opacity: 0.7 }}>
                  Onchain Storage
                </p>
              </div>
            </div>
          </div>

          {/* Storage Model */}
          <div className="terminal-container rounded-none p-8 mb-8">
            <h2 className="text-3xl font-bold mb-4" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}>
              &gt; STORAGE_MODEL
            </h2>
            <div className="space-y-4" style={{ fontFamily: "'bitArray-A2', monospace", fontSize: '18px', color: '#d1ffd1', opacity: 0.8, lineHeight: '1.8' }}>
              <div>
                <strong style={{ opacity: 1 }}>Chunking:</strong> Files are split into 890-byte chunks to maximize Solana's account data limits.
              </div>
              <div>
                <strong style={{ opacity: 1 }}>PDAs (Program Derived Addresses):</strong> Each chunk is stored in a unique PDA controlled by the Pinocchio smart contract.
              </div>
              <div>
                <strong style={{ opacity: 1 }}>Immutability:</strong> Once stored, data cannot be modified or deleted - it's permanent.
              </div>
              <div>
                <strong style={{ opacity: 1 }}>Rent:</strong> You pay once upfront to cover Solana's rent-exempt storage requirements. No recurring fees.
              </div>
            </div>
          </div>

          {/* Fee Structure */}
          <div className="terminal-container rounded-none p-8 mb-8">
            <h2 className="text-3xl font-bold mb-4" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}>
              &gt; FEE_STRUCTURE
            </h2>
            <p className="mb-4" style={{ fontFamily: "'bitArray-A2', monospace", fontSize: '18px', color: '#d1ffd1', opacity: 0.8, lineHeight: '1.8' }}>
              Pinocchio uses a one-time payment model. You pay for storage once, and your files are stored forever.
            </p>
            <div className="border-2 border-[#a1ffa1] p-6 bg-[rgba(0,255,0,0.05)]">
              <div className="text-center mb-4">
                <div className="text-4xl font-bold" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}>
                  ~$0.0013 / MB
                </div>
                <p style={{ fontFamily: "'bitArray-A2', monospace", fontSize: '16px', color: '#d1ffd1', opacity: 0.7 }}>
                  One-time payment. Stored forever.
                </p>
              </div>
              <div className="text-sm" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1', opacity: 0.6 }}>
                * Pricing based on current Solana rent-exempt requirements. Subject to network conditions.
              </div>
            </div>
          </div>

          {/* Technical Benefits */}
          <div className="terminal-container rounded-none p-8 mb-8">
            <h2 className="text-3xl font-bold mb-4" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}>
              &gt; TECHNICAL_BENEFITS
            </h2>
            <div className="space-y-6">
              <div className="flex gap-4">
                <div className="text-2xl" style={{ color: '#d1ffd1' }}>✓</div>
                <div>
                  <div className="font-bold mb-1" style={{ fontFamily: "'bitArray-A2', monospace", fontSize: '20px', color: '#d1ffd1' }}>
                    Censorship Resistance
                  </div>
                  <p style={{ fontFamily: "'bitArray-A2', monospace", fontSize: '16px', color: '#d1ffd1', opacity: 0.7, lineHeight: '1.6' }}>
                    No central authority can delete or modify your files. Storage is controlled by immutable smart contracts.
                  </p>
                </div>
              </div>
              <div className="flex gap-4">
                <div className="text-2xl" style={{ color: '#d1ffd1' }}>✓</div>
                <div>
                  <div className="font-bold mb-1" style={{ fontFamily: "'bitArray-A2', monospace", fontSize: '20px', color: '#d1ffd1' }}>
                    Validator-Backed Availability
                  </div>
                  <p style={{ fontFamily: "'bitArray-A2', monospace", fontSize: '16px', color: '#d1ffd1', opacity: 0.7, lineHeight: '1.6' }}>
                    Your data is replicated across 2,000+ Solana validators globally. No single point of failure.
                  </p>
                </div>
              </div>
              <div className="flex gap-4">
                <div className="text-2xl" style={{ color: '#d1ffd1' }}>✓</div>
                <div>
                  <div className="font-bold mb-1" style={{ fontFamily: "'bitArray-A2', monospace", fontSize: '20px', color: '#d1ffd1' }}>
                    Verifiable Storage
                  </div>
                  <p style={{ fontFamily: "'bitArray-A2', monospace", fontSize: '16px', color: '#d1ffd1', opacity: 0.7, lineHeight: '1.6' }}>
                    Every file has a unique onchain address. Anyone can verify the data exists using Solana explorers.
                  </p>
                </div>
              </div>
              <div className="flex gap-4">
                <div className="text-2xl" style={{ color: '#d1ffd1' }}>✓</div>
                <div>
                  <div className="font-bold mb-1" style={{ fontFamily: "'bitArray-A2', monospace", fontSize: '20px', color: '#d1ffd1' }}>
                    Cost Effective
                  </div>
                  <p style={{ fontFamily: "'bitArray-A2', monospace", fontSize: '16px', color: '#d1ffd1', opacity: 0.7, lineHeight: '1.6' }}>
                    2000x cheaper than traditional cloud storage over time. Pay once, not monthly.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Decentralization */}
          <div className="terminal-container rounded-none p-8 mb-8">
            <h2 className="text-3xl font-bold mb-4" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}>
              &gt; DECENTRALIZATION
            </h2>
            <p className="mb-4" style={{ fontFamily: "'bitArray-A2', monospace", fontSize: '18px', color: '#d1ffd1', opacity: 0.8, lineHeight: '1.8' }}>
              Unlike traditional cloud storage (AWS, Google Cloud, Dropbox), Pinocchio doesn't rely on centralized servers. Instead, your data is stored across the Solana validator network:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="border-2 border-[#a1ffa1] p-4">
                <div className="text-xl font-bold mb-2" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}>
                  Web2 Storage
                </div>
                <ul className="space-y-2" style={{ fontFamily: "'bitArray-A2', monospace", fontSize: '16px', color: '#d1ffd1', opacity: 0.7 }}>
                  <li>• Centralized servers</li>
                  <li>• Recurring monthly fees</li>
                  <li>• Can be censored</li>
                  <li>• Single point of failure</li>
                  <li>• Terms can change</li>
                </ul>
              </div>
              <div className="border-2 border-[#a1ffa1] p-4 bg-[rgba(0,255,0,0.05)]">
                <div className="text-xl font-bold mb-2" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}>
                  Pinocchio (Web3)
                </div>
                <ul className="space-y-2" style={{ fontFamily: "'bitArray-A2', monospace", fontSize: '16px', color: '#d1ffd1', opacity: 0.7 }}>
                  <li>• 2,000+ validators</li>
                  <li>• One-time payment</li>
                  <li>• Censorship-resistant</li>
                  <li>• Globally distributed</li>
                  <li>• Immutable contracts</li>
                </ul>
              </div>
            </div>
          </div>

          {/* CTA */}
          <div className="terminal-container rounded-none p-8 text-center">
            <h2 className="text-3xl font-bold mb-4" style={{ fontFamily: "'bitArray-A2', monospace", color: '#d1ffd1' }}>
              READY_TO_GET_STARTED?
            </h2>
            <p className="mb-6" style={{ fontFamily: "'bitArray-A2', monospace", fontSize: '18px', color: '#d1ffd1', opacity: 0.8 }}>
              Start storing files permanently on Solana today.
            </p>
            <button
              onClick={() => navigate('/dashboard')}
              className="btn-primary group px-8 py-4 font-bold text-lg rounded-none shadow-[0_0_50px_rgba(0,255,0,0.5)]"
              style={{
                fontFamily: "'bitArray-A2', monospace",
                fontSize: '24px',
              }}
            >
              <span className="relative z-10 flex items-center justify-center gap-2">
                &gt; ENTER_APP
                <span className="group-hover:translate-x-2 transition-transform text-2xl">→</span>
              </span>
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="w-full border-t-2 border-t-[#d1ffd1] bg-black/90 backdrop-blur-sm py-4 mt-16" style={{ boxShadow: '0 0 15px rgba(0, 255, 0, 0.3)' }}>
          <div className="max-w-7xl mx-auto px-4 text-center text-xs" style={{ color: '#d1ffd1', fontFamily: "'bitArray-A2', monospace", fontSize: '16px', textShadow: '0 0 5px rgba(0, 255, 0, 0.5)' }}>
            © 2025 IQ Labs Development Team
          </div>
        </div>
      </div>
    </>
  )
}
