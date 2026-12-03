import PetAppearance from '../pet/PetAppearance'
import treatImage from '../assets/ui/treat.png'
import emptyBowl from '../assets/ui/empty_bowl.png'
import fewBowl from '../assets/ui/few_bowl.png'
import fullBowl from '../assets/ui/full_bowl.png'
import './HomeScene.css'

export default function HomeScene({ pet, cosmetics = {}, targetRef, treats = 0, busy = false, onFeed, onTreatPointerDown, onDressUp }) {
  return <section className="home-scene" aria-label={`${pet.name}’s room`}>
    <div className="home-pet" ref={targetRef}><span className="pet-ground-shadow" aria-hidden="true" /><PetAppearance className="home-pet-image" pet={pet} cosmetics={cosmetics} /></div>
    <button type="button" className="treat-group" disabled={!treats || busy} onClick={onFeed} onPointerDown={onTreatPointerDown} aria-label={`Feed ${pet.name}. ${treats} treats available`}>
      <img className="treat-bowl" src={treats === 0 ? emptyBowl : treats <= 5 ? fewBowl : fullBowl} alt="" />
      <span className="treat-label"><img src={treatImage} className="treat-icon" alt="" />{treats >= 1000 ? `${Math.floor(treats / 1000)}K` : treats}</span>
    </button>
    <button type="button" className="home-customize" onClick={onDressUp}><span>Dress up</span></button>
  </section>
}
