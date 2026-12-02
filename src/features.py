"""Qo'l landmarklarini model uchun xususiyatlarga aylantirish (collect va live bir xil ishlatadi)."""
import numpy as np

def normalize(points, is_left=False):
    """21 ta (x,y,z) nuqta -> 63 xususiyat. Bilak markaz, kattalik 1 ga keltiriladi."""
    a = np.array(points, dtype=np.float32).reshape(21, 3)
    if is_left:                      # chap qo'lni o'ng qo'lga akslantirish
        a[:, 0] *= -1
    a = a - a[0]
    scale = np.linalg.norm(a[:, :2], axis=1).max()
    if scale < 1e-6:
        return None
    return (a / scale).flatten()

class HandExtractor:
    def __init__(self):
        import mediapipe as mp                      # kech import: testlarda kerak emas
        self.hands = mp.solutions.hands.Hands(
            static_image_mode=False, max_num_hands=1,
            min_detection_confidence=0.6, min_tracking_confidence=0.5)

    def __call__(self, frame_rgb):
        """(xususiyatlar yoki None, mediapipe natijasi)"""
        res = self.hands.process(frame_rgb)
        if not res.multi_hand_landmarks:
            return None, res
        lm = res.multi_hand_landmarks[0]
        pts = [(p.x, p.y, p.z) for p in lm.landmark]
        is_left = res.multi_handedness[0].classification[0].label == "Left"
        return normalize(pts, is_left), res