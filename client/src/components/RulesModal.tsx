import React from 'react';
import { X, BookOpen } from 'lucide-react';

interface RulesModalProps {
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = ({ onClose }) => {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <BookOpen size={18} /> Aturan Main TEBAK SIMBOL
          </h3>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="rules-body">
          <div className="rule-block">
            <h4>1. Dek & Pembagian</h4>
            <p>
              Menggunakan <strong>52 kartu standar</strong> tanpa Joker (4 simbol: ♥ Love, ♦ Diamond, ♣ Clover, ♠ Spade). Maksimal <strong>6 pemain</strong>, masing-masing menerima <strong>4 kartu tertutup</strong> di awal.
            </p>
          </div>

          <div className="rule-block">
            <h4>2. Giliran & Tebakan (Tanpa Bluffing)</h4>
            <ul>
              <li>Pilih salah satu <strong>angka</strong> di tanganmu, lalu tebak <strong>simbol lain yang belum kamu miliki</strong> dari tangan salah satu lawan.</li>
              <li><strong>Dilarang bluffing:</strong> kamu tidak boleh menebak simbol yang sudah kamu pegang sendiri.</li>
              <li><strong>Jika BENAR:</strong> Lawan menyerahkan kartu itu dan kamu <strong>berhak menebak lagi</strong> hingga tebakanmu salah.</li>
              <li><strong>Jika SALAH:</strong> Kamu wajib mengambil <strong>1 kartu dari Draw Pile</strong> dan giliran berpindah. Jika Draw Pile sudah habis, permainan tetap lanjut tanpa mengambil kartu.</li>
            </ul>
          </div>

          <div className="rule-block">
            <h4>3. Strategi Deduksi</h4>
            <p>
              Setiap kali seseorang bertanya (misal: <em>"Punya As Diamond?"</em>), seluruh meja tahu bahwa penanya <strong>pasti memegang As</strong> dan simbol miliknya <strong>bukan Diamond</strong>. Gunakan riwayat pertanyaan untuk menebak balik!
            </p>
          </div>

          <div className="rule-block">
            <h4>4. Set, Spectator, & Nilai Poin</h4>
            <ul>
              <li>Kumpulkan <strong>4 simbol lengkap</strong> untuk satu angka agar turun menjadi set dan mencetak poin.</li>
              <li><strong>Nilai Poin:</strong> Angka <strong>2–10</strong> sesuai angka, <strong>J / Q / K = 10 poin</strong>, dan <strong>As = 11 poin</strong>.</li>
              <li><strong>Kartu Habis:</strong> Jika kartu di tanganmu habis, kamu berhenti bermain sebagai <strong>Spectator</strong> hingga permainan selesai (poinmu tetap dihitung).</li>
              <li><strong>Last Survivor:</strong> Jika tinggal 1 pemain aktif sementara Draw Pile bersisa, ia otomatis mengambil sisa Draw Pile dan menyelesaikan semua set terakhir.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
