import { tr } from "./locale";
import { rooms, type Room } from "./api";
// Shared perspective and floor, with a different composition for each room.
export function Guide({ room }: { room: Room }) {
  return (
    <svg
      className="guide"
      role="img"
      aria-label={rooms[room][1] + tr("构图示意")}
      viewBox="0 0 360 270"
    >
      <defs>
        <linearGradient id="wall" x2="0" y2="1">
          <stop stopColor="#e8f3fb" />
          <stop offset="1" stopColor="#bbd3e8" />
        </linearGradient>
        <linearGradient id="floor" x2="0" y2="1">
          <stop stopColor="#dfc7aa" />
          <stop offset="1" stopColor="#f9ead6" />
        </linearGradient>
      </defs>
      <rect width="360" height="270" fill="url(#wall)" />
      <path d="M0 0L42 30V164L0 206M360 0L318 30V164L360 206" fill="#a9c5dc" />
      <path d="M0 206L42 164H318L360 206V270H0Z" fill="url(#floor)" />
      <path
        d="M50 164L-25 270M120 164L80 270M190 164V270M260 164L310 270"
        stroke="#d3ac85"
        opacity=".55"
      />
      <g strokeLinejoin="round" strokeLinecap="round">
        {room === "bathroom" && (
          <>
            <path
              d="M180 40H302V169L324 190H177Z"
              fill="#8dc1d9"
              opacity=".65"
            />
            <path
              d="M180 40V192H325M302 40V169H180"
              fill="none"
              stroke="white"
              strokeWidth="5"
            />
            <path
              d="M268 140V74Q268 57 248 57H229M216 63H241M268 121H255"
              stroke="#517695"
              fill="none"
              strokeWidth="5"
            />
            <rect x="70" y="88" width="69" height="55" rx="8" fill="#fff" />
            <path d="M72 146H143L134 186H82Z" fill="#d5e3ea" />
            <rect x="64" y="132" width="87" height="27" rx="13" fill="white" />
            <path d="M74 131H142" stroke="#7093b0" strokeWidth="4" />
            <rect
              x="39"
              y="218"
              width="282"
              height="11"
              rx="3"
              fill="#a57f62"
            />
          </>
        )}
        {room === "bedroom" && (
          <>
            <rect
              x="48"
              y="72"
              width="153"
              height="105"
              rx="12"
              fill="#b78861"
            />
            <rect x="43" y="121" width="167" height="70" rx="12" fill="#fff" />
            <rect x="56" y="98" width="64" height="37" rx="9" fill="#fffaf1" />
            <rect x="129" y="98" width="60" height="37" rx="9" fill="#fffaf1" />
            <path d="M45 135H207L224 173V200H29V173Z" fill="#7ba3c7" />
            <path d="M30 174H222" stroke="#5981a6" strokeWidth="5" />
            <rect
              x="224"
              y="128"
              width="64"
              height="50"
              rx="5"
              fill="#c99b70"
            />
            <path d="M254 127V98" stroke="#926e53" strokeWidth="5" />
            <path d="M230 103L240 75H267L279 103Z" fill="#fff1c1" />
            <path
              d="M252 194L279 222H319"
              fill="none"
              stroke="#fff"
              strokeDasharray="5 7"
              strokeWidth="4"
            />
          </>
        )}
        {room === "hallway" && (
          <>
            <rect x="118" y="30" width="122" height="137" fill="#fff" />
            <rect x="125" y="36" width="108" height="131" fill="#7498b7" />
            <circle cx="216" cy="108" r="5" fill="white" />
            <rect x="110" y="165" width="139" height="9" fill="#a07856" />
            <path d="M0 97L85 112V175L0 210" fill="#c69970" />
            <path
              d="M0 112L85 122M0 172L85 154"
              stroke="#a07451"
              strokeWidth="3"
            />
            <path
              d="M155 237L169 189M210 237L194 189"
              stroke="#fff"
              strokeDasharray="7 7"
              strokeWidth="4"
            />
          </>
        )}
        {room === "kitchen" && (
          <>
            <rect x="53" y="43" width="242" height="46" rx="3" fill="#fff" />
            <rect
              x="49"
              y="122"
              width="251"
              height="53"
              rx="3"
              fill="#739ab4"
            />
            <path
              d="M130 43V90M220 43V90M130 122V175M220 122V175"
              stroke="#b6cee1"
              strokeWidth="3"
            />
            <path d="M45 120H304" stroke="#fff" strokeWidth="9" />
            <path
              d="M98 113V101Q98 90 110 97"
              fill="none"
              stroke="#537187"
              strokeWidth="5"
            />
            <path d="M225 102H266L261 116H230Z" fill="#a0755a" />
            <path d="M83 185H223L234 208H62Z" fill="#d89b77" />
            <path d="M52 224H308" stroke="#b59070" strokeWidth="6" />
          </>
        )}
        <path
          d="M21 48V21H48M312 21H339V48M21 222V249H48M312 249H339V222"
          stroke="white"
          strokeWidth="3"
          fill="none"
        />
      </g>
    </svg>
  );
}
