import React, { useState } from 'react';
import { useSystem } from '../../contexts/SystemContext';
import { PlantProfile } from '../../types';
import {
  Leaf,
  Plus,
  Edit2,
  Trash2,
  Check,
  X,
  MapPin,
  Calendar,
  Layers,
  Activity,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';

export const PlantProfilesPage: React.FC = () => {
  const {
    profiles,
    activeProfile,
    setActiveProfile,
    reloadProfiles,
  } = useSystem();

  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingProfile, setEditingProfile] = useState<PlantProfile | null>(null);

  // Form inputs
  const [name, setName] = useState<string>('');
  const [species, setSpecies] = useState<string>('Zamioculcas zamiifolia (ZZ Plant)');
  const [location, setLocation] = useState<string>('Medi-Caps University Plant Electrophysiology Lab');
  const [plantingDate, setPlantingDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [healthStatus, setHealthStatus] = useState<'healthy' | 'stressed' | 'dormant' | 'flowering'>('healthy');
  const [electrode1, setElectrode1] = useState<string>('Upper Succulent Leaflet Lamina (RA / +IN)');
  const [electrode2, setElectrode2] = useState<string>('Lower Rachis / Petiole Stem Base (LA / -IN)');
  const [reference, setReference] = useState<string>('Not Used (Two-Electrode Experimental: RA & LA only)');

  const handleOpenCreate = () => {
    setEditingProfile(null);
    setName('');
    setSpecies('Zamioculcas zamiifolia (ZZ Plant)');
    setLocation('Medi-Caps University Plant Electrophysiology Lab');
    setPlantingDate(new Date().toISOString().split('T')[0]);
    setHealthStatus('healthy');
    setElectrode1('Upper Succulent Leaflet Lamina (RA / +IN)');
    setElectrode2('Lower Rachis / Petiole Stem Base (LA / -IN)');
    setReference('Not Used (Two-Electrode Experimental: RA & LA only)');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (p: PlantProfile) => {
    setEditingProfile(p);
    setName(p.name);
    setSpecies(p.species);
    setLocation(p.location);
    setPlantingDate(p.plantingDate);
    setHealthStatus(p.healthStatus);
    setElectrode1(p.electrodePlacement.electrode1);
    setElectrode2(p.electrodePlacement.electrode2);
    setReference(p.electrodePlacement.reference);
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name,
      species,
      location,
      plantingDate,
      healthStatus,
      electrodePlacement: {
        electrode1,
        electrode2,
        reference,
        material: 'High-Grade 316L Stainless Steel Needles',
      },
    };

    if (editingProfile) {
      await fetch(`/api/profiles/${editingProfile.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } else {
      await fetch('/api/profiles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    }

    await reloadProfiles();
    setIsModalOpen(false);
  };

  const handleDelete = async (id: string) => {
    if (profiles.length <= 1) {
      alert('Cannot delete the last remaining plant specimen profile.');
      return;
    }
    await fetch(`/api/profiles/${id}`, { method: 'DELETE' });
    await reloadProfiles();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-[#111726] border border-[#1e293b] rounded-xl p-5 shadow-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Leaf className="w-5 h-5 text-emerald-400" />
            <h1 className="text-lg font-bold font-mono text-slate-100">
              PLANT PROFILE MANAGEMENT
            </h1>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Maintain specimen metadata, electrode placement records, species varieties, and individual calibration profiles.
          </p>
        </div>

        <button
          onClick={handleOpenCreate}
          className="flex items-center gap-1.5 text-xs px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-mono font-semibold shadow-[0_0_12px_rgba(16,185,129,0.3)] transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>New Specimen Profile</span>
        </button>
      </div>

      {/* Profile Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {profiles.map((p) => {
          const isActive = activeProfile?.id === p.id;

          return (
            <div
              key={p.id}
              className={`bg-[#111726] border rounded-xl p-5 flex flex-col justify-between transition-all ${
                isActive
                  ? 'border-emerald-500/60 bg-[#152033] shadow-[0_0_15px_rgba(16,185,129,0.2)]'
                  : 'border-[#1e293b] hover:border-slate-700'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold font-mono text-slate-100">{p.name}</h3>
                    <span className="text-xs text-emerald-400 italic">{p.species}</span>
                  </div>
                  {isActive ? (
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                      ACTIVE SPECIMEN
                    </span>
                  ) : (
                    <button
                      onClick={() => setActiveProfile(p)}
                      className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors"
                    >
                      Select
                    </button>
                  )}
                </div>

                <div className="my-3 space-y-1.5 text-xs font-mono text-slate-400 bg-[#0d121e] border border-[#1e293b] rounded-lg p-3">
                  <div className="flex items-center gap-1.5 text-slate-300">
                    <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span className="truncate">{p.location}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-300">
                    <Calendar className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span>Planted: {p.plantingDate}</span>
                  </div>
                  <div className="pt-2 border-t border-[#1e293b] space-y-1 text-[11px]">
                    <div className="text-slate-500 font-semibold text-[10px] uppercase">
                      Electrode Placement:
                    </div>
                    <div>+ Diff: <span className="text-slate-300">{p.electrodePlacement.electrode1}</span></div>
                    <div>- Diff: <span className="text-slate-300">{p.electrodePlacement.electrode2}</span></div>
                    <div>Ref: <span className="text-slate-300">{p.electrodePlacement.reference}</span></div>
                  </div>
                </div>
              </div>

              {/* Bottom Actions */}
              <div className="flex items-center justify-between pt-2 border-t border-[#1e293b] text-xs font-mono">
                <span className="text-slate-500">Events: <strong className="text-slate-200">{p.totalEvents || 0}</strong></span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleOpenEdit(p)}
                    className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-colors"
                    title="Edit Profile"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(p.id)}
                    className="p-1.5 rounded hover:bg-red-500/10 text-slate-500 hover:text-red-400 transition-colors"
                    title="Delete Profile"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-[#111726] border border-[#23324d] rounded-xl max-w-lg w-full p-6 shadow-2xl space-y-4 font-mono text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#1e293b] pb-3">
              <h3 className="text-sm font-bold text-slate-100">
                {editingProfile ? 'EDIT PLANT SPECIMEN' : 'REGISTER NEW PLANT SPECIMEN'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-slate-400 mb-1">Specimen Identifier Name:</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="e.g. ZZ Plant Specimen #3"
                  className="w-full bg-[#0d121e] border border-[#1e293b] rounded p-2 text-slate-200 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Botanical Species:</label>
                <input
                  type="text"
                  required
                  value={species}
                  onChange={e => setSpecies(e.target.value)}
                  placeholder="e.g. Zamioculcas zamiifolia (ZZ Plant)"
                  className="w-full bg-[#0d121e] border border-[#1e293b] rounded p-2 text-slate-200 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Location / Pot:</label>
                  <input
                    type="text"
                    value={location}
                    onChange={e => setLocation(e.target.value)}
                    className="w-full bg-[#0d121e] border border-[#1e293b] rounded p-2 text-slate-200 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Planting Date:</label>
                  <input
                    type="date"
                    value={plantingDate}
                    onChange={e => setPlantingDate(e.target.value)}
                    className="w-full bg-[#0d121e] border border-[#1e293b] rounded p-2 text-slate-200 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-[#1e293b] space-y-2">
                <span className="text-[10px] uppercase text-emerald-400 font-bold block">
                  Electrode Placement Setup
                </span>
                <div>
                  <label className="block text-slate-400 mb-1">Signal Electrode 1 (+ Diff):</label>
                  <input
                    type="text"
                    value={electrode1}
                    onChange={e => setElectrode1(e.target.value)}
                    className="w-full bg-[#0d121e] border border-[#1e293b] rounded p-2 text-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Signal Electrode 2 (- Diff):</label>
                  <input
                    type="text"
                    value={electrode2}
                    onChange={e => setElectrode2(e.target.value)}
                    className="w-full bg-[#0d121e] border border-[#1e293b] rounded p-2 text-slate-200"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Optional 3rd Electrode / RL Note (Not Required):</label>
                  <input
                    type="text"
                    value={reference}
                    onChange={e => setReference(e.target.value)}
                    placeholder="Not Used (Two-Electrode Experimental)"
                    className="w-full bg-[#0d121e] border border-[#1e293b] rounded p-2 text-slate-200"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#1e293b]">
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 rounded bg-slate-800 text-slate-300 hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
              >
                Save Specimen Profile
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
