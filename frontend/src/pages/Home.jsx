import SpecularButton from '../components/SpecularButton';
import { IconEye } from '../components/Icons';
import './Home.css';

export default function Home({ onNavigate }) {
  return (
    <div className="title-screen">
      <header className="title-screen__nav">
        <span className="title-screen__brand">
          <IconEye width={20} height={20} />
          Retinize
        </span>
        <div className="title-screen__links">
          <SpecularButton
            size="sm"
            tint="#ffffff"
            tintOpacity={0.02}
            textColor="#c9c9c6"
            baseColor="#6b6b68"
            onClick={() => onNavigate('dashboard')}
          >
            Dashboard
          </SpecularButton>
          <SpecularButton
            size="sm"
            tint="#ffffff"
            tintOpacity={0.9}
            textColor="#111110"
            baseColor="#c9c9c6"
            onClick={() => onNavigate('scan')}
          >
            Start a scan
          </SpecularButton>
        </div>
      </header>

      <main className="title-screen__hero">
        <span className="title-screen__eyebrow">Diabetic retinopathy severity</span>
        <h1 className="title-screen__title">Retinize</h1>
        <p className="title-screen__lead">
          Upload a retinal fundus photo and get a combined severity estimate from
          three machine learning models, with every result open to clinical review.
        </p>
        <SpecularButton
          size="lg"
          tint="#ffffff"
          tintOpacity={0.9}
          textColor="#111110"
          baseColor="#c9c9c6"
          onClick={() => onNavigate('scan')}
        >
          Start a scan
        </SpecularButton>
      </main>

      <p className="title-screen__footnote">
        Research and educational tool. Not a medical device, and not a substitute
        for a clinical eye screening.
      </p>
    </div>
  );
}
