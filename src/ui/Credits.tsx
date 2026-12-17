const garage = 'https://github.com/NotHGM/save-garage'

export function CardCredit() {
  return (
    <span>
      Based on Save Garage by NotHGM (
      <a href={garage} target="_blank" rel="noreferrer">
        {garage}
      </a>
      )
    </span>
  )
}
