// The drawing Jaan shares: a floor plan on paper, light in both colour modes like any shared window.
export function SaunaPlan() {
  return (
    <svg
      viewBox="0 0 1200 750"
      role="img"
      aria-label="Floor plan of a sauna with a steam room, a washroom, a dressing room and a terrace"
      className="meet-plan"
    >
      <g className="meet-plan-floor">
        <path d="M140 130h300v330H140z" />
        <path d="M140 470h920v150H140z" />
      </g>
      <g className="meet-plan-thin">
        <path d="M152 142h84v306h-84M194 142v306M236 142h192v66H236" />
        <path d="M356 372h72v76h-72zM372 388h40v44h-40z" />
        <path d="M140 500h920M140 530h920M140 560h920M140 590h920" />
        <path d="M486 142v60h60v-60M516 172h.1M1000 142h48v190h-48zM880 142h108v40H880z" />
        <path d="M440 380a70 70 0 0 1 70 70M700 300a70 70 0 0 0 70-70M850 460a80 80 0 0 1 80-80" />
        <path d="M140 84h300M440 84h260M700 84h360M140 74v20M440 74v20M700 74v20M1060 74v20M94 130v330M84 130h20M84 460h20" />
      </g>
      <path
        className="meet-plan-wall"
        d="M930 460h130V130H140v330h300M510 460h340M440 130v250M700 130v100M700 300v160"
      />
      <path className="meet-plan-glass" d="M140 230v120M800 130h180" />
      <g className="meet-plan-name">
        <text x="336" y="300">
          Steam room
        </text>
        <text x="570" y="300">
          Washroom
        </text>
        <text x="876" y="300">
          Dressing room
        </text>
        <text x="600" y="556">
          Terrace
        </text>
      </g>
      <g className="meet-plan-size">
        <text x="290" y="66">
          3.0 m
        </text>
        <text x="570" y="66">
          2.6 m
        </text>
        <text x="880" y="66">
          3.6 m
        </text>
        <text x="58" y="302">
          3.3 m
        </text>
        <text x="392" y="362">
          Stove
        </text>
      </g>
      <text x="1060" y="692" className="meet-plan-title" textAnchor="end">
        Sauna in Võsu
      </text>
    </svg>
  );
}
