import unittest
from partners import shared,N,torch

class Bearings(unittest.TestCase):
    def test_shared_relative_directions(self):
        data=torch.zeros(N,359)
        data[:,20]=1
        data[:,170]=1
        data[:,19]=data[:,332]=data[:,354]=1
        present=torch.ones(N,3,dtype=torch.bool)
        present[0,2]=False
        def angles():
            torch.manual_seed(14)
            return shared(data,present,True).reshape(N,3,80)[:,:,68:].reshape(N,3,3,2,2)
        x=angles()
        self.assertFalse(x[0,:2,2].any())
        self.assertTrue(torch.equal(x[:,0,1],x[:,1,0]))
        self.assertTrue(torch.equal(x[:,0,2],x[:,2,0]))
        self.assertTrue((x[:,0,0,0,0]>=.99619).all())
        self.assertTrue((x[:,0,0,1,1]>=.99619).all())
        self.assertTrue((x[:,1,0,0,1]>=.99619).all())
        self.assertTrue((x[:,0,0,0,1].std()>.01))
        data[:,20]*=20
        data[:,170]*=30
        self.assertTrue(torch.allclose(x,angles()))

if __name__=='__main__':unittest.main()
