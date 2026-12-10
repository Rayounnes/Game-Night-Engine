export function MiamiBackdrop() {
  return (
    <div className="miami-backdrop" aria-hidden="true">
      <div className="sky-glow" />
      <div className="sun" />
      <div className="cloud cloud-one" />
      <div className="cloud cloud-two" />
      <svg className="city" viewBox="0 0 1600 360" preserveAspectRatio="none">
        <path
          d="M0 278h92v-87h42v87h54V150h84v128h65V94h88v184h45V207h93v71h58V133h75v145h54V178h112v100h58V80h94v198h48V189h107v89h66V118h84v160h76v-68h91v68h95v82H0z"
          fill="currentColor"
        />
        <path d="M0 318h1600v42H0z" fill="currentColor" />
      </svg>
      <div className="ocean" />
      <div className="palm palm-left"><span /></div>
      <div className="palm palm-right"><span /></div>
      <div className="grain" />
    </div>
  )
}
