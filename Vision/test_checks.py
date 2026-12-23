import unittest,hashlib,tempfile,json
from pathlib import Path
import pymupdf
from validate import validate
class Check(unittest.TestCase):
 def setUp(self):
  tmp=tempfile.TemporaryDirectory()
  self.addCleanup(tmp.cleanup)
  self.src=Path(tmp.name)/'input.pdf'
  with pymupdf.open() as pdf:
   page=pdf.new_page()
   page.insert_text((50,50),'Vendor X INV-66 2026-01-02\nBlue socks   3   100   10%   5%\nTotal 283.50')
   pdf.save(self.src)
  self.item=dict(description='Blue socks',quantity='3',unit_price='100',discount_percent='10',gst_percent='5')
  self.page=dict(items=[self.item],supplier='Vendor X',invoice='INV-66',date='2026-01-02',grand_total='283.50',phone='',email='',address='',due_date='',freight='')
  self.answer=dict(pages=[dict(extraction=self.page)],sha256=hashlib.sha256(self.src.read_bytes()).hexdigest())
 def check(self):return validate(self.src,self.answer)
 def test_repeat_prediction(self):
  self.page['items'].append(dict(self.item,description='BLUE SOCKS',unit_price='100.00'))
  r=self.check()
  self.assertEqual(r['predicted'],2)
  self.assertEqual(len(r['lines']),1)
  self.assertTrue(any('possible duplicate' in w for w in r['warnings']))
 def test_arithmetic(self):
  r=self.check()
  self.assertEqual(r['expectedDraft'],28350)
  self.assertEqual(r['total'],28350)
 def test_invented(self):
  self.item['quantity']='12'
  self.assertFalse(self.check()['lines'])
 def test_mismatched_input(self):
  self.answer['sha256']=''
  with self.assertRaises(ValueError):self.check()
 def test_missing_page(self):
  self.answer['pages']=[]
  with self.assertRaises(ValueError):self.check()
 def test_missing_gst(self):
  self.item['gst_percent']=''
  self.assertEqual(self.check()['lines'][0]['gst'],'')
  self.assertTrue(any('differs' in w for w in self.check()['warnings']))

class ColumnRoles(unittest.TestCase):
 def verify(self,text,tables,q=3,price=100):
  from columns import verify_columns
  from validate import norm
  return verify_columns(tables,text,'Socks 5',q,price,norm)
 def test_inverted_text(self):
  self.assertTrue(self.verify('Item Rate Qty Amount\nSocks 5 100 3 300',[]))
 def test_swapped_text(self):
  with self.assertRaises(ValueError):self.verify('Item Qty Rate Amount\nSocks 5 100 3 300',[])
 def test_swapped_grid(self):
  with self.assertRaises(ValueError):self.verify('',[[['Name','Quantity','Unit price'],['Socks 5','100','3']]])
 def test_line_total_as_price(self):
  with self.assertRaises(ValueError):self.verify('Item Qty Rate Amount\nSocks 5 3 100 300',[],3,300)
 def test_no_header(self):
  self.assertFalse(self.verify('Socks 5 3 100 300',[]))

class PartyEvidence(unittest.TestCase):
 setUp=Check.setUp
 check=Check.check
 def test_buyer_name_withheld(self):
  from unittest.mock import patch
  self.page['supplier']='Company Y'
  self.page['email']='buyer@example.com'
  with patch('validate.document',return_value=[(None,'Seller: Vendor X\nBill To:\nCompany Y\nbuyer@example.com',[])]):
   result=self.check()
  self.assertNotIn('supplier',result)
  self.assertNotIn('email',result)
 def test_distinct_parties(self):
  from validate import party_role
  text='Supplier: Company A   Ship To: Company B'
  self.assertEqual(party_role(text,'Company A'),'seller')
  self.assertEqual(party_role(text,'Company B'),'buyer')
 def test_dual_role(self):
  from validate import party_role
  self.assertEqual(party_role('Sold by: North\nBuyer: North','North'),'buyer')
 def test_buyer_phone(self):
  from validate import party_role
  self.assertEqual(party_role('Customer Name: Other\nPhone +91 92345-67890','919234567890'),'buyer')

 def test_footer_does_not_inherit_buyer(self):
  from validate import party_role
  self.assertEqual(party_role('Seller: West\nBill To: East\nItem Qty Rate\nThank you from West','West'),'seller')
